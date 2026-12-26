import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { formatQuantity } from '@recetario/shared';

export interface ShoppingListItem {
  id: string;
  name: string;
  quantity: number | null;
  unit: string | null;
  checked: boolean;
  recipes: string[];
}

interface ShoppingListContextValue {
  items: ShoppingListItem[];
  pendingCount: number;
  addIngredientsFromRecipe: (
    recipeTitle: string,
    ingredients: Array<{ name: string; quantity: number | null; unit: string | null }>
  ) => void;
  addCustomItem: (name: string) => void;
  toggleItem: (id: string) => void;
  removeItem: (id: string) => void;
  clearChecked: () => void;
  clearAll: () => void;
  formatAsText: () => string;
}

const STORAGE_KEY = 'recetario_shopping_list_v1';

const ShoppingListContext = createContext<ShoppingListContextValue | undefined>(undefined);

function normalizeKey(name: string, unit: string | null): string {
  const normName = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
  const normUnit = (unit || '').toLowerCase().trim();
  return `${normName}::${normUnit}`;
}

export function ShoppingListProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<ShoppingListItem[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    } catch {
      // ignore storage quota errors
    }
  }, [items]);

  const addIngredientsFromRecipe = useCallback(
    (
      recipeTitle: string,
      ingredients: Array<{ name: string; quantity: number | null; unit: string | null }>
    ) => {
      setItems((prev) => {
        const next = prev.map((x) => ({ ...x, recipes: [...x.recipes] }));

        for (const ing of ingredients) {
          const key = normalizeKey(ing.name, ing.unit);
          const existing = next.find(
            (item) => !item.checked && normalizeKey(item.name, item.unit) === key
          );

          if (existing) {
            if (existing.quantity !== null && ing.quantity !== null) {
              existing.quantity = Math.round((existing.quantity + ing.quantity) * 100) / 100;
            } else if (existing.quantity === null && ing.quantity !== null) {
              existing.quantity = ing.quantity;
            }
            if (recipeTitle && !existing.recipes.includes(recipeTitle)) {
              existing.recipes.push(recipeTitle);
            }
          } else {
            next.push({
              id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
              name: ing.name.trim(),
              quantity: ing.quantity,
              unit: ing.unit,
              checked: false,
              recipes: recipeTitle ? [recipeTitle] : [],
            });
          }
        }

        return next;
      });
    },
    []
  );

  const addCustomItem = useCallback((name: string) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    setItems((prev) => [
      ...prev,
      {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        name: trimmed,
        quantity: null,
        unit: null,
        checked: false,
        recipes: [],
      },
    ]);
  }, []);

  const toggleItem = useCallback((id: string) => {
    setItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, checked: !item.checked } : item))
    );
  }, []);

  const removeItem = useCallback((id: string) => {
    setItems((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const clearChecked = useCallback(() => {
    setItems((prev) => prev.filter((item) => !item.checked));
  }, []);

  const clearAll = useCallback(() => {
    setItems([]);
  }, []);

  const formatAsText = useCallback(() => {
    const lines = ['🛒 *Lista de la compra — recetario.*'];
    for (const item of items) {
      const prefix = item.checked ? '✅' : '▫️';
      const qtyStr =
        item.quantity !== null
          ? `${formatQuantity(item.quantity)}${item.unit ? ` ${item.unit}` : ''} `
          : item.unit
            ? `${item.unit} `
            : '';
      lines.push(`${prefix} ${qtyStr}${item.name}`);
    }
    return lines.join('\n');
  }, [items]);

  const pendingCount = items.filter((i) => !i.checked).length;

  return (
    <ShoppingListContext.Provider
      value={{
        items,
        pendingCount,
        addIngredientsFromRecipe,
        addCustomItem,
        toggleItem,
        removeItem,
        clearChecked,
        clearAll,
        formatAsText,
      }}
    >
      {children}
    </ShoppingListContext.Provider>
  );
}

export function useShoppingList() {
  const ctx = useContext(ShoppingListContext);
  if (!ctx) throw new Error('useShoppingList must be used inside ShoppingListProvider');
  return ctx;
}
