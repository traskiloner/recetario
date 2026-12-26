import {
  Bot,
  CakeSlice,
  ChefHat,
  Coffee,
  Croissant,
  Droplets,
  Flame,
  Hand,
  Salad,
  Soup,
  Utensils,
  Wind,
} from 'lucide-react';

export const AVAILABLE_CATEGORY_ICONS = [
  { key: 'hand', label: 'A mano' },
  { key: 'bot', label: 'Robot de cocina' },
  { key: 'flame', label: 'Horno / Fuego' },
  { key: 'wind', label: 'Freidora de aire' },
  { key: 'soup', label: 'Olla / Cuchara' },
  { key: 'salad', label: 'Entrante / Ensalada' },
  { key: 'utensils', label: 'Plato principal' },
  { key: 'cake', label: 'Postre / Repostería' },
  { key: 'croissant', label: 'Masas y panes' },
  { key: 'droplet', label: 'Salsas y básicos' },
  { key: 'coffee', label: 'Desayuno / Bebida' },
  { key: 'chef', label: 'Especial Chef' },
];

export function CategoryIcon({ name, className = 'w-4 h-4' }: { name?: string; className?: string }) {
  switch (name) {
    case 'hand':
      return <Hand className={className} />;
    case 'bot':
      return <Bot className={className} />;
    case 'flame':
      return <Flame className={className} />;
    case 'wind':
      return <Wind className={className} />;
    case 'soup':
      return <Soup className={className} />;
    case 'salad':
      return <Salad className={className} />;
    case 'cake':
      return <CakeSlice className={className} />;
    case 'croissant':
      return <Croissant className={className} />;
    case 'droplet':
      return <Droplets className={className} />;
    case 'coffee':
      return <Coffee className={className} />;
    case 'chef':
      return <ChefHat className={className} />;
    case 'utensils':
    default:
      return <Utensils className={className} />;
  }
}
