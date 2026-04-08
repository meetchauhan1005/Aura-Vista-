export interface Category {
  id: number;
  name: string;
  slug: string;
  description: string;
  icon: string;
  image: string;
  itemCount: number;
  featured?: boolean;
}

export const CATEGORIES: Category[] = [
  {
    id: 1,
    name: 'Sofas & Seating',
    slug: 'sofas-seating',
    description: 'Sofas, sectionals, armchairs & accent seating',
    icon: 'fas fa-couch',
    image: 'https://images.unsplash.com/photo-1555041469-a586c61ea9bc?w=600&h=400&fit=crop&q=90',
    itemCount: 85,
    featured: true
  },
  {
    id: 2,
    name: 'Bedroom Furniture',
    slug: 'bedroom-furniture',
    description: 'Beds, wardrobes, dressers & bedside tables',
    icon: 'fas fa-bed',
    image: 'https://images.unsplash.com/photo-1567538096630-e0c55bd6374c?w=600&h=400&fit=crop&q=90',
    itemCount: 92
  },
  {
    id: 3,
    name: 'Dining & Kitchen',
    slug: 'dining-kitchen-furniture',
    description: 'Dining tables, chairs, bar stools & kitchen sets',
    icon: 'fas fa-utensils',
    image: 'https://images.unsplash.com/photo-1617806118233-18e1de247200?w=600&h=400&fit=crop&q=90',
    itemCount: 67
  },
  {
    id: 4,
    name: 'Storage & Cabinets',
    slug: 'storage-cabinets',
    description: 'Cabinets, shelves, bookcases & storage units',
    icon: 'fas fa-archive',
    image: 'https://images.unsplash.com/photo-1616486338812-3dadae4b4ace?w=600&h=400&fit=crop&q=90',
    itemCount: 54
  },
  {
    id: 5,
    name: 'Office Furniture',
    slug: 'office-furniture',
    description: 'Desks, office chairs, workstations & accessories',
    icon: 'fas fa-briefcase',
    image: 'https://images.unsplash.com/photo-1593642632559-0c6d3fc62b89?w=600&h=400&fit=crop&q=90',
    itemCount: 43
  },
  {
    id: 6,
    name: 'Outdoor & Garden',
    slug: 'outdoor-garden-furniture',
    description: 'Outdoor seating, patio sets & garden furniture',
    icon: 'fas fa-leaf',
    image: 'https://images.unsplash.com/photo-1600210492493-0946911123ea?w=600&h=400&fit=crop&q=90',
    itemCount: 38,
    featured: true
  },
  {
    id: 7,
    name: 'Home Decor',
    slug: 'home-decor',
    description: 'Lamps, rugs, wall art, mirrors & decorative accents',
    icon: 'fas fa-paint-brush',
    image: 'https://images.unsplash.com/photo-1586023492125-27b2c045efd7?w=600&h=400&fit=crop&q=90',
    itemCount: 61,
    featured: true
  }
];

export function getCategoryBySlug(slug: string): Category | undefined {
  return CATEGORIES.find(c => c.slug === slug);
}

export function getCategoryById(id: number): Category | undefined {
  return CATEGORIES.find(c => c.id === id);
}
