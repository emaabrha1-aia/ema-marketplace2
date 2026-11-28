import React from 'react';
import {
  Armchair,
  Briefcase,
  Car,
  HeartPulse,
  Home,
  Laptop,
  Package,
  Shirt,
  Smartphone,
  Sprout,
  Tag,
  Wrench,
} from 'lucide-react';

interface CategoryIconProps {
  name: string;
  className?: string;
}

export const CategoryIcon: React.FC<CategoryIconProps> = ({ name, className = 'w-5 h-5' }) => {
  switch (name) {
    case 'Laptop':
      return <Laptop className={className} />;
    case 'Smartphone':
      return <Smartphone className={className} />;
    case 'Car':
      return <Car className={className} />;
    case 'Home':
      return <Home className={className} />;
    case 'Shirt':
      return <Shirt className={className} />;
    case 'Armchair':
      return <Armchair className={className} />;
    case 'Briefcase':
      return <Briefcase className={className} />;
    case 'Sprout':
      return <Sprout className={className} />;
    case 'Wrench':
      return <Wrench className={className} />;
    case 'HeartPulse':
      return <HeartPulse className={className} />;
    case 'Tag':
      return <Tag className={className} />;
    default:
      return <Package className={className} />;
  }
};
