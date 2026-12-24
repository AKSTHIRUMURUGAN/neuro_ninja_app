import { GROCERY_CATEGORIES, type GroceryCategory, type ShoppingItem } from './shopping-types';

const UNIT_ALIASES: Record<string, string> = {
  pc: 'pcs',
  pcs: 'pcs',
  piece: 'pcs',
  pieces: 'pcs',
  kg: 'kg',
  kgs: 'kg',
  kilo: 'kg',
  kilos: 'kg',
  g: 'g',
  gm: 'g',
  gms: 'g',
  gram: 'g',
  grams: 'g',
  l: 'liters',
  lt: 'liters',
  liter: 'liters',
  liters: 'liters',
  litre: 'liters',
  litres: 'liters',
  ml: 'ml',
  pack: 'pack',
  packs: 'pack',
  pkt: 'pack',
  box: 'box',
  boxes: 'box',
  bunch: 'bunch',
  jar: 'jar',
  jars: 'jar',
  tub: 'tub',
  bar: 'bar',
  bars: 'bar',
  bottle: 'bottle',
  bottles: 'bottle',
  dozen: 'dozen',
  doz: 'dozen',
  bag: 'bag',
  bags: 'bag',
  can: 'can',
  cans: 'can',
};

const CATEGORY_KEYWORDS: { category: GroceryCategory; words: string[] }[] = [
  {
    category: 'produce',
    words: [
      'apple', 'banana', 'berry', 'berries', 'blueberry', 'strawberry', 'orange', 'lemon', 'lime',
      'mango', 'grape', 'avocado', 'spinach', 'kale', 'broccoli', 'tomato', 'onion', 'garlic',
      'potato', 'carrot', 'pepper', 'lettuce', 'cucumber', 'ginger', 'coriander', 'cilantro',
      'mint', 'sprout', 'mushroom', 'fruit', 'veg', 'vegetable', 'salad', 'celery', 'cabbage',
      'cauliflower', 'beetroot', 'herb', 'parsley', 'zucchini', 'chilli', 'chili',
    ],
  },
  {
    category: 'protein',
    words: [
      'chicken', 'beef', 'lamb', 'mutton', 'pork', 'turkey', 'fish', 'salmon', 'tuna', 'shrimp',
      'prawn', 'meat', 'steak', 'ribeye', 'tofu', 'tempeh', 'paneer', 'seitan', 'soya', 'soy',
      'bacon', 'sausage', 'ham', 'duck',
    ],
  },
  {
    category: 'dairy',
    words: [
      'milk', 'egg', 'eggs', 'yogurt', 'yoghurt', 'curd', 'dahi', 'cheese', 'butter', 'ghee',
      'cream', 'kefir', 'whey curd', 'cheddar', 'mozzarella', 'parmesan', 'almond milk', 'oat milk',
    ],
  },
  {
    category: 'bakery',
    words: [
      'bread', 'bun', 'bagel', 'croissant', 'toast', 'sourdough', 'roti', 'chapati', 'naan',
      'tortilla', 'wrap', 'pita', 'muffin', 'cake', 'pastry', 'baguette',
    ],
  },
  {
    category: 'frozen',
    words: [
      'frozen', 'ice cream', 'gelato', 'popsicle', 'edamame', 'peas frozen', 'nugget', 'fries',
    ],
  },
  {
    category: 'beverages',
    words: [
      'water', 'tea', 'matcha', 'coffee', 'espresso', 'juice', 'soda', 'cola', 'kombucha',
      'smoothie', 'drink', 'coconut water', 'sparkling', 'green tea', 'chai',
    ],
  },
  {
    category: 'snacks',
    words: [
      'almond', 'walnut', 'cashew', 'pistachio', 'nut', 'nuts', 'seed', 'chia', 'flax',
      'chocolate', 'chip', 'chips', 'popcorn', 'cracker', 'cookie', 'biscuit', 'granola',
      'trail mix', 'date', 'dates', 'raisin', 'snack', 'protein bar', 'macadamia',
    ],
  },
  {
    category: 'supplements',
    words: [
      'protein', 'whey', 'creatine', 'vitamin', 'omega', 'fish oil', 'magnesium', 'zinc',
      'electrolyte', 'electrolytes', 'probiotic', 'collagen', 'supplement', 'ashwagandha',
      'melatonin', 'iron', 'calcium', 'biotin', 'preworkout', 'bcaa',
    ],
  },
  {
    category: 'household',
    words: [
      'soap', 'detergent', 'shampoo', 'conditioner', 'toothpaste', 'brush', 'tissue', 'paper',
      'towel', 'trash', 'garbage', 'sponge', 'cleaner', 'spray', 'bleach', 'foil', 'wrap film',
      'dishwash', 'sanitiser', 'sanitizer', 'lotion', 'deodorant', 'napkin', 'battery', 'bulb',
    ],
  },
  {
    category: 'pantry',
    words: [
      'oat', 'oats', 'rice', 'pasta', 'noodle', 'flour', 'atta', 'dal', 'lentil', 'bean', 'beans',
      'chickpea', 'oil', 'olive oil', 'vinegar', 'sauce', 'salt', 'sugar', 'honey', 'spice',
      'turmeric', 'pepper', 'cinnamon', 'peanut butter', 'jam', 'cereal', 'quinoa', 'chia',
      'bread crumb', 'baking', 'yeast', 'coconut', 'maple', 'syrup', 'canned', 'tomato paste',
    ],
  },
];

export interface ParsedQuickItem {
  name: string;
  quantity: number;
  unit: string;
  category: GroceryCategory;
}

/**
 * Predicts the best grocery aisle category from an item's name.
 */
export function detectGroceryCategory(rawName: string): GroceryCategory {
  const lower = rawName.toLowerCase();
  // Check supplements before dairy so "whey protein" maps to supplements
  const priorityOrder: GroceryCategory[] = [
    'supplements',
    'frozen',
    'beverages',
    'bakery',
    'household',
    'snacks',
    'protein',
    'dairy',
    'produce',
    'pantry',
  ];

  for (const cat of priorityOrder) {
    const entry = CATEGORY_KEYWORDS.find((c) => c.category === cat);
    if (!entry) continue;
    for (const word of entry.words) {
      if (word.includes(' ')) {
        if (lower.includes(word)) return cat;
      } else {
        const re = new RegExp(`\\b${word}\\b`, 'i');
        if (re.test(lower)) return cat;
      }
    }
  }

  return 'pantry';
}

/**
 * Parses natural-language input like "2 kg chicken", "6 eggs", "1.5L almond milk", or "Spinach".
 */
export function parseQuickShoppingInput(raw: string): ParsedQuickItem {
  const trimmed = raw.trim().replace(/\s+/g, ' ');
  if (!trimmed) {
    return { name: '', quantity: 1, unit: 'pcs', category: 'pantry' };
  }

  // Case 1: "<qty><unit> <name>" or "<qty> <unit> <name>"
  const leadingQtyUnit = trimmed.match(/^(\d+(?:\.\d+)?)\s*([a-zA-Z]+)\s+(.+)$/);
  if (leadingQtyUnit) {
    const qty = parseFloat(leadingQtyUnit[1]);
    const maybeUnit = UNIT_ALIASES[leadingQtyUnit[2].toLowerCase()];
    if (maybeUnit && qty > 0) {
      const cleanName = capitalize(leadingQtyUnit[3].trim());
      return {
        name: cleanName,
        quantity: qty,
        unit: maybeUnit,
        category: detectGroceryCategory(cleanName),
      };
    }
  }

  // Case 2: "<qty> <name>" (e.g. "6 bananas", "2 avocados")
  const leadingQty = trimmed.match(/^(\d+(?:\.\d+)?)\s+(.+)$/);
  if (leadingQty) {
    const qty = parseFloat(leadingQty[1]);
    if (qty > 0) {
      const cleanName = capitalize(leadingQty[2].trim());
      return {
        name: cleanName,
        quantity: qty,
        unit: 'pcs',
        category: detectGroceryCategory(cleanName),
      };
    }
  }

  // Case 3: "<name> x<qty>" or "<name> (<qty>)"
  const trailingQty = trimmed.match(/^(.+?)\s+(?:x\s*(\d+(?:\.\d+)?)|(\d+(?:\.\d+)?)\s*([a-zA-Z]+))$/i);
  if (trailingQty) {
    const baseName = capitalize(trailingQty[1].trim());
    if (trailingQty[2]) {
      return {
        name: baseName,
        quantity: parseFloat(trailingQty[2]) || 1,
        unit: 'pcs',
        category: detectGroceryCategory(baseName),
      };
    }
    const maybeUnit = trailingQty[4] ? UNIT_ALIASES[trailingQty[4].toLowerCase()] : undefined;
    if (maybeUnit) {
      return {
        name: baseName,
        quantity: parseFloat(trailingQty[3]) || 1,
        unit: maybeUnit,
        category: detectGroceryCategory(baseName),
      };
    }
  }

  const cleanName = capitalize(trimmed);
  return {
    name: cleanName,
    quantity: 1,
    unit: 'pcs',
    category: detectGroceryCategory(cleanName),
  };
}

function capitalize(str: string): string {
  if (!str) return '';
  return str.charAt(0).toUpperCase() + str.slice(1);
}

/**
 * Formats a shopping list grouped by aisle for clean sharing via WhatsApp/SMS/Notes.
 */
export function formatShoppingListForShare(listName: string, items: ShoppingItem[]): string {
  const unchecked = items.filter((i) => !i.isChecked);
  const checked = items.filter((i) => i.isChecked);

  const lines: string[] = [`🛒 ${listName}`];
  if (unchecked.length === 0 && checked.length === 0) {
    lines.push('(List is empty)');
    return lines.join('\n');
  }

  const groups = new Map<GroceryCategory, ShoppingItem[]>();
  for (const item of unchecked) {
    const arr = groups.get(item.category) ?? [];
    arr.push(item);
    groups.set(item.category, arr);
  }

  for (const [cat, catItems] of groups.entries()) {
    const label = GROCERY_CATEGORIES[cat]?.label ?? cat;
    lines.push('', label);
    for (const it of catItems) {
      const qtyLabel = it.quantity === 1 && it.unit === 'pcs' ? '' : ` (${it.quantity} ${it.unit})`;
      const noteLabel = it.notes ? ` — ${it.notes}` : '';
      lines.push(`☐ ${it.name}${qtyLabel}${noteLabel}`);
    }
  }

  if (checked.length > 0) {
    lines.push('', `✅ In Cart (${checked.length})`);
    for (const it of checked) {
      lines.push(`☑ ${it.name}`);
    }
  }

  return lines.join('\n');
}
