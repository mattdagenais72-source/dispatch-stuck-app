import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { InstallPrompt } from "./components/InstallPrompt";
import Index from "./pages/Index";
import Auth from "./pages/Auth";
import Driver from "./pages/Driver";
import ShareLocation from "./pages/ShareLocation";
import TrackDriver from "./pages/TrackDriver";
import PaymentSuccess from "./pages/PaymentSuccess";
import CustomerBids from "./pages/CustomerBids";
import FormTesting from "./pages/FormTesting";
import NotFound from "./pages/NotFound";

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <InstallPrompt />
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<Index />} />
          <Route path="/auth" element={<Auth />} />
          <Route path="/driver" element={<Driver />} />
          <Route path="/share-location/:jobId" element={<ShareLocation />} />
          <Route path="/track/:token" element={<TrackDriver />} />
          <Route path="/payment-success" element={<PaymentSuccess />} />
          <Route path="/customer-bids" element={<CustomerBids />} />
          <Route path="/form-testing" element={<FormTesting />} />
          {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
          <Route path="*" element={<NotFound />} />
        </Routes>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
