import { LucideIcon } from "lucide-react";

interface StatsCardProps {
  title: string;
  value: string | number;
  icon: LucideIcon;
  trend?: string;
  onClick?: () => void;
  isActive?: boolean;
}

export const StatsCard = ({ title, value, icon: Icon, trend, onClick, isActive }: StatsCardProps) => {
  return (
    <div 
      className={`bg-card rounded-lg p-6 border transition-all ${
        onClick ? 'cursor-pointer hover:border-primary' : 'hover:border-primary/50'
      } ${
        isActive ? 'border-primary ring-2 ring-primary/20' : 'border-border'
      }`}
      onClick={onClick}
    >
      <div className="flex items-center justify-between mb-2">
        <p className="text-sm text-muted-foreground">{title}</p>
        <Icon className="h-5 w-5 text-primary" />
      </div>
      <div className="flex items-end justify-between">
        <h3 className="text-3xl font-bold text-foreground">{value}</h3>
        {trend && (
          <span className="text-sm text-success">{trend}</span>
        )}
      </div>
    </div>
  );
};
