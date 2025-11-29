import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Label } from "@/components/ui/label";
import { CalendarIcon, FileText, DollarSign } from "lucide-react";
import { format } from "date-fns";
import { cn } from "@/lib/utils";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

export const ReportsDialog = () => {
  const [open, setOpen] = useState(false);
  const [startDate, setStartDate] = useState<Date>();
  const [endDate, setEndDate] = useState<Date>();
  const [loading, setLoading] = useState(false);
  const [report, setReport] = useState<{
    totalJobs: number;
    totalRevenue: number;
    byStatus: Record<string, { count: number; revenue: number }>;
  } | null>(null);

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
    }).format(amount);
  };

  const generateReport = async () => {
    if (!startDate || !endDate) {
      toast.error("Please select both start and end dates");
      return;
    }

    if (startDate > endDate) {
      toast.error("Start date must be before end date");
      return;
    }

    setLoading(true);
    try {
      const { data: jobs, error } = await supabase
        .from('jobs')
        .select('*')
        .gte('created_at', startDate.toISOString())
        .lte('created_at', new Date(endDate.getTime() + 86400000).toISOString()); // Add 1 day to include end date

      if (error) throw error;

      const totalJobs = jobs?.length || 0;
      const totalRevenue = jobs?.reduce((sum, job) => sum + (job.price || 0), 0) || 0;
      
      const byStatus: Record<string, { count: number; revenue: number }> = {};
      jobs?.forEach(job => {
        const status = job.status || 'unknown';
        if (!byStatus[status]) {
          byStatus[status] = { count: 0, revenue: 0 };
        }
        byStatus[status].count++;
        byStatus[status].revenue += job.price || 0;
      });

      setReport({
        totalJobs,
        totalRevenue,
        byStatus,
      });

      toast.success("Report generated successfully!");
    } catch (error) {
      console.error('Error generating report:', error);
      toast.error("Failed to generate report");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" className="gap-2">
          <FileText className="h-4 w-4" />
          Reports
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-2xl">Revenue Reports</DialogTitle>
          <DialogDescription>
            Generate reports for total revenue within a date range
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-6">
          {/* Date Range Selection */}
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>Start Date</Label>
              <Popover>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    className={cn(
                      "w-full justify-start text-left font-normal",
                      !startDate && "text-muted-foreground"
                    )}
                  >
                    <CalendarIcon className="mr-2 h-4 w-4" />
                    {startDate ? format(startDate, "PPP") : "Pick a date"}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                  <Calendar
                    mode="single"
                    selected={startDate}
                    onSelect={setStartDate}
                    initialFocus
                    className="pointer-events-auto"
                  />
                </PopoverContent>
              </Popover>
            </div>

            <div className="space-y-2">
              <Label>End Date</Label>
              <Popover>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    className={cn(
                      "w-full justify-start text-left font-normal",
                      !endDate && "text-muted-foreground"
                    )}
                  >
                    <CalendarIcon className="mr-2 h-4 w-4" />
                    {endDate ? format(endDate, "PPP") : "Pick a date"}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                  <Calendar
                    mode="single"
                    selected={endDate}
                    onSelect={setEndDate}
                    initialFocus
                    className="pointer-events-auto"
                  />
                </PopoverContent>
              </Popover>
            </div>
          </div>

          <Button 
            onClick={generateReport} 
            disabled={loading || !startDate || !endDate}
            className="w-full"
          >
            {loading ? "Generating..." : "Generate Report"}
          </Button>

          {/* Report Results */}
          {report && (
            <div className="space-y-4 pt-4 border-t">
              <h3 className="text-lg font-semibold">Report Summary</h3>
              
              {/* Overall Stats */}
              <div className="grid grid-cols-2 gap-4">
                <div className="bg-secondary/30 p-4 rounded-lg">
                  <p className="text-sm text-muted-foreground mb-1">Total Jobs</p>
                  <p className="text-2xl font-bold">{report.totalJobs}</p>
                </div>
                <div className="bg-primary/10 p-4 rounded-lg">
                  <p className="text-sm text-muted-foreground mb-1">Total Revenue</p>
                  <p className="text-2xl font-bold text-primary flex items-center gap-2">
                    <DollarSign className="h-5 w-5" />
                    {formatCurrency(report.totalRevenue)}
                  </p>
                </div>
              </div>

              {/* Breakdown by Status */}
              <div>
                <h4 className="font-semibold mb-3">Breakdown by Status</h4>
                <div className="space-y-2">
                  {Object.entries(report.byStatus).map(([status, data]) => (
                    <div key={status} className="flex items-center justify-between bg-secondary/20 p-3 rounded-lg">
                      <div>
                        <p className="font-medium capitalize">{status}</p>
                        <p className="text-sm text-muted-foreground">{data.count} jobs</p>
                      </div>
                      <p className="font-bold text-lg">{formatCurrency(data.revenue)}</p>
                    </div>
                  ))}
                </div>
              </div>

              {startDate && endDate && (
                <p className="text-sm text-muted-foreground text-center pt-2">
                  Report for {format(startDate, "PPP")} to {format(endDate, "PPP")}
                </p>
              )}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
};
