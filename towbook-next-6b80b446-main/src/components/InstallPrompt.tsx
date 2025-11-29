import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { X, Download, Smartphone } from "lucide-react";

export const InstallPrompt = () => {
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);
  const [showPrompt, setShowPrompt] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [isStandalone, setIsStandalone] = useState(false);

  useEffect(() => {
    console.log('InstallPrompt mounted');
    
    // Check if iOS
    const iOS = /iPad|iPhone|iPod/.test(navigator.userAgent);
    setIsIOS(iOS);
    console.log('iOS detected:', iOS);
    console.log('User agent:', navigator.userAgent);

    // Check if already installed (standalone mode)
    const standalone = window.matchMedia('(display-mode: standalone)').matches || 
                      (window.navigator as any).standalone === true;
    setIsStandalone(standalone);
    console.log('Already installed:', standalone);

    // If already installed, don't show prompt
    if (standalone) {
      return;
    }

    const handler = (e: Event) => {
      console.log('beforeinstallprompt event fired!', e);
      e.preventDefault();
      setDeferredPrompt(e);
      
      // Check if user has dismissed before
      const dismissed = localStorage.getItem('install_prompt_dismissed');
      console.log('Previously dismissed:', dismissed);
      if (!dismissed) {
        setShowPrompt(true);
      }
    };

    window.addEventListener('beforeinstallprompt', handler);

    // For iOS or if no event fires, show prompt after a delay
    const timer = setTimeout(() => {
      const dismissed = localStorage.getItem('install_prompt_dismissed');
      console.log('Timer fired - iOS:', iOS, 'deferredPrompt:', !!deferredPrompt, 'dismissed:', dismissed);
      if (!dismissed && (iOS || !deferredPrompt)) {
        console.log('Showing install prompt via timer');
        setShowPrompt(true);
      }
    }, 3000);

    return () => {
      window.removeEventListener('beforeinstallprompt', handler);
      clearTimeout(timer);
    };
  }, [deferredPrompt]);

  const handleInstall = async () => {
    console.log('Install button clicked! deferredPrompt:', !!deferredPrompt, 'isIOS:', isIOS);
    
    if (deferredPrompt) {
      console.log('Showing native install prompt...');
      try {
        deferredPrompt.prompt();
        const { outcome } = await deferredPrompt.userChoice;
        console.log('User choice outcome:', outcome);
        
        if (outcome === 'accepted') {
          console.log('User accepted the install prompt');
        }
        
        setDeferredPrompt(null);
        setShowPrompt(false);
      } catch (error) {
        console.error('Error showing install prompt:', error);
      }
    } else {
      console.log('No deferred prompt available, closing dialog');
      // Just close for now (iOS users already saw instructions)
      handleDismiss();
    }
  };

  const handleDismiss = () => {
    console.log('Dismissing install prompt');
    localStorage.setItem('install_prompt_dismissed', 'true');
    setShowPrompt(false);
  };

  if (!showPrompt || isStandalone) return null;

  return (
    <Card className="fixed bottom-4 left-4 right-4 z-50 max-w-md mx-auto shadow-lg border-primary/20">
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-2">
            <Smartphone className="h-5 w-5 text-primary" />
            <CardTitle className="text-lg">Install STUCK App</CardTitle>
          </div>
          <Button variant="ghost" size="icon" onClick={handleDismiss} className="h-8 w-8">
            <X className="h-4 w-4" />
          </Button>
        </div>
        <CardDescription className="space-y-3 pt-2">
          <p>Install the app for offline support, faster access, and push notifications.</p>
          
          {isIOS ? (
            <div className="bg-primary/10 p-3 rounded-lg space-y-2">
              <p className="font-semibold text-sm">📱 iPhone/iPad Instructions:</p>
              <ol className="list-decimal list-inside space-y-1.5 text-sm">
                <li>Tap the Share button <span className="inline-block px-2 py-0.5 bg-background/80 rounded text-xs ml-1">⬆️</span></li>
                <li>Scroll down and tap <strong>"Add to Home Screen"</strong></li>
                <li>Tap <strong>"Add"</strong> to confirm</li>
              </ol>
            </div>
          ) : (
            <div className="bg-primary/10 p-3 rounded-lg space-y-2">
              <p className="font-semibold text-sm">💻 Installation Instructions:</p>
              <ul className="list-disc list-inside space-y-1.5 text-sm">
                <li>Look for an install icon in your browser's address bar</li>
                <li>Or check your browser menu for "Install app" option</li>
                <li>Click to add this app to your home screen</li>
              </ul>
            </div>
          )}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex gap-2">
        {!isIOS && deferredPrompt ? (
          <>
            <Button onClick={handleInstall} className="flex-1">
              <Download className="h-4 w-4 mr-2" />
              Install Now
            </Button>
            <Button variant="outline" onClick={handleDismiss} className="flex-1">
              Maybe Later
            </Button>
          </>
        ) : (
          <Button variant="outline" onClick={handleDismiss} className="w-full">
            Got it!
          </Button>
        )}
      </CardContent>
    </Card>
  );
};
