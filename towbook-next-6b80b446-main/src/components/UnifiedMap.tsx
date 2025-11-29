import { useEffect, useRef, useState } from 'react';
import mapboxgl from 'mapbox-gl';
import 'mapbox-gl/dist/mapbox-gl.css';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Users, MapPin } from 'lucide-react';
import { MAPBOX_PUBLIC_TOKEN } from '@/config/mapbox';
import { Tables } from '@/integrations/supabase/types';

interface Driver {
  id: string;
  name: string | null;
  email: string | null;
  phone_number: string | null;
  current_latitude: number;
  current_longitude: number;
  location_updated_at: string;
  is_available: boolean;
}

interface UnifiedMapProps {
  jobs: Tables<'jobs'>[];
  activeTab: string;
}

const UnifiedMap = ({ jobs, activeTab }: UnifiedMapProps) => {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<mapboxgl.Map | null>(null);
  const jobMarkersRef = useRef<mapboxgl.Marker[]>([]);
  const driverMarkersRef = useRef<Map<string, mapboxgl.Marker>>(new Map());
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [onlineCount, setOnlineCount] = useState(0);

  // Initialize map
  useEffect(() => {
    const initializeMap = async () => {
      if (!mapContainerRef.current || mapRef.current) return;

      mapboxgl.accessToken = MAPBOX_PUBLIC_TOKEN;

      const map = new mapboxgl.Map({
        container: mapContainerRef.current,
        style: 'mapbox://styles/mapbox/streets-v12',
        center: [-98.5795, 39.8283], // Center of USA
        zoom: 4,
      });

      map.addControl(new mapboxgl.NavigationControl(), 'top-right');
      mapRef.current = map;

      await new Promise((resolve) => map.on('load', resolve));

      // Fetch initial drivers
      fetchDrivers();
    };

    initializeMap();

    // Set up real-time subscription for driver location updates
    const channel = supabase
      .channel('unified-map-updates')
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'profiles',
        },
        () => {
          fetchDrivers();
        }
      )
      .subscribe();

    return () => {
      jobMarkersRef.current.forEach(marker => marker.remove());
      jobMarkersRef.current = [];
      driverMarkersRef.current.forEach(marker => marker.remove());
      driverMarkersRef.current.clear();
      
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
      
      supabase.removeChannel(channel);
    };
  }, []);

  // Fetch drivers
  const fetchDrivers = async () => {
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('role', 'driver')
        .not('current_latitude', 'is', null)
        .not('current_longitude', 'is', null);

      if (error) throw error;

      const driverData = data as Driver[];
      setDrivers(driverData);
      setOnlineCount(driverData.filter(d => d.is_available).length);
      updateDriverMarkers(driverData);
    } catch (error) {
      console.error('Error fetching drivers:', error);
    }
  };

  // Update driver markers
  const updateDriverMarkers = (driversList: Driver[]) => {
    if (!mapRef.current) return;

    // Remove markers for drivers no longer in the list
    const currentDriverIds = new Set(driversList.map(d => d.id));
    driverMarkersRef.current.forEach((marker, driverId) => {
      if (!currentDriverIds.has(driverId)) {
        marker.remove();
        driverMarkersRef.current.delete(driverId);
      }
    });

    // Add or update markers for each driver
    driversList.forEach((driver) => {
      const coords: [number, number] = [driver.current_longitude, driver.current_latitude];
      
      // Check if location was updated recently (within last 10 minutes)
      const locationAge = Date.now() - new Date(driver.location_updated_at).getTime();
      const isRecent = locationAge < 10 * 60 * 1000;

      if (driverMarkersRef.current.has(driver.id)) {
        // Update existing marker position
        driverMarkersRef.current.get(driver.id)!.setLngLat(coords);
      } else {
        // Create new marker
        const el = document.createElement('div');
        el.className = 'relative';
        
        const bgColor = 'bg-orange-500';
        
        el.innerHTML = `
          <div class="${bgColor} w-10 h-10 rounded-full border-4 border-white shadow-lg flex items-center justify-center cursor-pointer hover:scale-110 transition-transform">
            <svg class="w-5 h-5 text-white" fill="currentColor" viewBox="0 0 20 20">
              <path fill-rule="evenodd" d="M10 9a3 3 0 100-6 3 3 0 000 6zm-7 9a7 7 0 1114 0H3z" clip-rule="evenodd"/>
            </svg>
          </div>
          ${driver.is_available && isRecent ? `
            <div class="absolute -top-1 -right-1 w-3 h-3 bg-orange-400 rounded-full border-2 border-white animate-pulse"></div>
          ` : ''}
        `;

        const popup = new mapboxgl.Popup({ offset: 25 })
          .setHTML(`
            <div class="p-3 min-w-[200px]">
              <div class="flex items-center justify-between mb-2">
                <h3 class="font-bold text-lg">${driver.name || 'Driver'}</h3>
                ${driver.is_available && isRecent ? 
                  '<span class="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-green-100 text-green-800">Available</span>' :
                  isRecent ?
                  '<span class="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-blue-100 text-blue-800">On Job</span>' :
                  '<span class="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-gray-100 text-gray-800">Offline</span>'
                }
              </div>
              ${driver.phone_number ? `<p class="text-sm text-gray-600 mb-1">📞 ${driver.phone_number}</p>` : ''}
              ${driver.email ? `<p class="text-sm text-gray-600 mb-1">✉️ ${driver.email}</p>` : ''}
              <p class="text-xs text-gray-500 mt-2">
                Last updated: ${new Date(driver.location_updated_at).toLocaleTimeString()}
              </p>
            </div>
          `);

        const marker = new mapboxgl.Marker({ element: el })
          .setLngLat(coords)
          .setPopup(popup)
          .addTo(mapRef.current!);

        driverMarkersRef.current.set(driver.id, marker);
      }
    });
  };

  // Update job markers when jobs change
  useEffect(() => {
    const updateJobMarkers = async () => {
      if (!mapRef.current) return;

      const map = mapRef.current;

      // Filter jobs based on active tab
      const filteredJobs = jobs.filter(job => {
        // Map tab values to job statuses
        if (activeTab === 'active') {
          return ['dispatched', 'enroute', 'on-site', 'dropped_off'].includes(job.status || '');
        }
        return job.status === activeTab;
      });

      if (!filteredJobs.length) {
        // Clear markers if no jobs to show
        jobMarkersRef.current.forEach(marker => marker.remove());
        jobMarkersRef.current = [];
        
        // Remove all route layers
        jobs.forEach(job => {
          if (map.getSource(`route-${job.id}`)) {
            map.removeLayer(`route-${job.id}`);
            map.removeSource(`route-${job.id}`);
          }
        });
        return;
      }

      // Clear existing job markers
      jobMarkersRef.current.forEach(marker => marker.remove());
      jobMarkersRef.current = [];

      // Remove existing route layers
      jobs.forEach(job => {
        if (map.getSource(`route-${job.id}`)) {
          map.removeLayer(`route-${job.id}`);
          map.removeSource(`route-${job.id}`);
        }
      });

      const bounds = new mapboxgl.LngLatBounds();
      let hasMarkers = false;

      // Add all driver locations to bounds
      drivers.forEach(driver => {
        bounds.extend([driver.current_longitude, driver.current_latitude]);
        hasMarkers = true;
      });

      // Process each filtered job
      for (const job of filteredJobs) {
        try {
          // Geocode pickup location
          const pickupResponse = await supabase.functions.invoke('mapbox-geocode', {
            body: { action: 'search', query: job.pickup_location }
          });

          if (pickupResponse.error || !pickupResponse.data.suggestions?.[0]) continue;

          const pickupCoords = pickupResponse.data.suggestions[0].center;

          // Create pickup marker
          const pickupEl = document.createElement('div');
          pickupEl.className = 'w-6 h-6 bg-green-500 rounded-full border-2 border-white shadow-lg';
          
          const pickupMarker = new mapboxgl.Marker({ element: pickupEl })
            .setLngLat(pickupCoords)
            .setPopup(
              new mapboxgl.Popup({ offset: 25 })
                .setHTML(`
                  <div class="p-2">
                    <h3 class="font-bold mb-1">Pickup</h3>
                    <p class="font-semibold">${job.customer_name}</p>
                    <p class="text-sm">${job.year} ${job.make} ${job.model}</p>
                    <p class="text-xs text-gray-600">${job.pickup_location}</p>
                  </div>
                `)
            )
            .addTo(map);

          jobMarkersRef.current.push(pickupMarker);
          bounds.extend(pickupCoords);
          hasMarkers = true;

          // Process destination if exists
          if (job.destination) {
            const destResponse = await supabase.functions.invoke('mapbox-geocode', {
              body: { action: 'search', query: job.destination }
            });

            if (destResponse.error || !destResponse.data.suggestions?.[0]) continue;

            const destCoords = destResponse.data.suggestions[0].center;

            // Create destination marker
            const destEl = document.createElement('div');
            destEl.className = 'w-6 h-6 bg-red-500 rounded-full border-2 border-white shadow-lg';
            
            const destMarker = new mapboxgl.Marker({ element: destEl })
              .setLngLat(destCoords)
              .setPopup(
                new mapboxgl.Popup({ offset: 25 })
                  .setHTML(`
                    <div class="p-2">
                      <h3 class="font-bold mb-1">Destination</h3>
                      <p class="font-semibold">${job.customer_name}</p>
                      <p class="text-xs text-gray-600">${job.destination}</p>
                    </div>
                  `)
              )
              .addTo(map);

            jobMarkersRef.current.push(destMarker);
            bounds.extend(destCoords);

            // Draw route line
            const routeResponse = await supabase.functions.invoke('mapbox-geocode', {
              body: {
                action: 'distance',
                origin: pickupCoords,
                destination: destCoords
              }
            });

            if (!routeResponse.error && routeResponse.data.routes?.[0]) {
              const route = routeResponse.data.routes[0];

              map.addSource(`route-${job.id}`, {
                type: 'geojson',
                data: {
                  type: 'Feature',
                  properties: {},
                  geometry: route.geometry
                }
              });

              map.addLayer({
                id: `route-${job.id}`,
                type: 'line',
                source: `route-${job.id}`,
                layout: {
                  'line-join': 'round',
                  'line-cap': 'round'
                },
                paint: {
                  'line-color': '#3b82f6',
                  'line-width': 3,
                  'line-opacity': 0.6
                }
              });
            }
          }
        } catch (error) {
          console.error('Error processing job:', job.id, error);
        }
      }

      // Fit map to show all markers
      if (hasMarkers) {
        map.fitBounds(bounds, { padding: 50, maxZoom: 12 });
      }
    };

    updateJobMarkers();
  }, [jobs, drivers, activeTab]);

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <CardTitle className="flex items-center gap-2">
            <MapPin className="h-5 w-5" />
            Jobs & Drivers Map
          </CardTitle>
          <div className="flex gap-2">
            <Badge variant="outline" className="flex items-center gap-1">
              <span className="w-2 h-2 bg-green-500 rounded-full animate-pulse"></span>
              {onlineCount} Available
            </Badge>
            <Badge variant="secondary">
              {drivers.length} Drivers
            </Badge>
            <Badge variant="secondary">
              {jobs.filter(job => {
                if (activeTab === 'active') {
                  return ['dispatched', 'enroute', 'on-site', 'dropped_off'].includes(job.status || '');
                }
                return job.status === activeTab;
              }).length} Jobs
            </Badge>
          </div>
        </div>
      </CardHeader>
      <CardContent className="p-0">
        <div ref={mapContainerRef} className="w-full h-[600px]" />
      </CardContent>
    </Card>
  );
};

export default UnifiedMap;
