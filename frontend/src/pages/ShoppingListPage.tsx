import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  Check,
  Copy,
  MessageCircle,
  Plus,
  ShoppingBasket,
  Trash2,
} from 'lucide-react';
import { formatQuantity } from '@recetario/shared';
import { useShoppingList } from '../context/ShoppingListContext';

export function ShoppingListPage() {
  const {
    items,
    addCustomItem,
    toggleItem,
    removeItem,
    clearChecked,
    clearAll,
    formatAsText,
  } = useShoppingList();

  const [newItem, setNewItem] = useState('');
  const [copied, setCopied] = useState(false);

  function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!newItem.trim()) return;
    addCustomItem(newItem);
    setNewItem('');
  }

  async function handleCopy() {
    await navigator.clipboard.writeText(formatAsText()).catch(() => undefined);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  }

  function handleWhatsApp() {
    const text = encodeURIComponent(formatAsText());
    window.open(`https://wa.me/?text=${text}`, '_blank', 'noopener,noreferrer');
  }

  const hasChecked = items.some((i) => i.checked);

  return (
    <div className="max-w-2xl mx-auto px-4 sm:px-6 pt-6 md:pt-10">
      <div className="flex items-center justify-between gap-3 mb-4">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--text-secondary)] hover:text-[var(--accent-terracotta)]"
        >
          <ArrowLeft className="w-4 h-4" />
          Seguir viendo recetas
        </Link>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <div>
          <h1 className="font-serif-display text-3xl font-bold">Lista de la compra</h1>
          <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
            Agrupa ingredientes de una o varias recetas y compártela por WhatsApp.
          </p>
        </div>

        {items.length > 0 && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border border-[var(--border-warm)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-[var(--accent-sage)]" />
                  <span>Copiada</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copiar</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleWhatsApp}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-[#25D366] text-white hover:opacity-95 shadow-2xs cursor-pointer"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span>Enviar por WhatsApp</span>
            </button>
          </div>
        )}
      </div>

      {/* Add custom item */}
      <form onSubmit={handleAdd} className="flex gap-2 mb-6">
        <input
          type="text"
          value={newItem}
          onChange={(e) => setNewItem(e.target.value)}
          placeholder="Añadir producto extra (ej. Papel de horno, Sal gorda...)"
          className="flex-1 px-4 py-3 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-warm)] text-sm focus:outline-none focus:ring-2 focus:ring-[var(--accent-terracotta)]"
        />
        <button
          type="submit"
          className="inline-flex items-center gap-1.5 px-4 py-3 rounded-2xl text-sm font-bold bg-[var(--accent-terracotta)] text-white hover:bg-[var(--accent-terracotta-hover)] cursor-pointer shrink-0"
        >
          <Plus className="w-4 h-4" />
          Añadir
        </button>
      </form>

      {items.length === 0 ? (
        <div className="rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-warm)] p-12 text-center">
          <ShoppingBasket className="w-10 h-10 text-[var(--accent-sage)] mx-auto mb-3" />
          <h2 className="font-serif-display text-xl font-bold mb-1.5">Tu lista está vacía</h2>
          <p className="text-sm text-[var(--text-secondary)] mb-5">
            Desde cualquier receta puedes pulsar <strong>"Añadir a la compra"</strong> con las
            raciones que necesites.
          </p>
          <Link
            to="/"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold bg-[var(--accent-terracotta)] text-white"
          >
            Explorar recetas
          </Link>
        </div>
      ) : (
        <div className="rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-warm)] p-4 sm:p-6 shadow-xs">
          <ul className="divide-y divide-[var(--border-warm)]/60">
            {items.map((item) => (
              <li
                key={item.id}
                className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
              >
                <button
                  type="button"
                  onClick={() => toggleItem(item.id)}
                  className="flex-1 flex items-start gap-3 text-left cursor-pointer"
                >
                  <span
                    className={`mt-0.5 w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition ${
                      item.checked
                        ? 'bg-[var(--accent-sage)] border-transparent text-white'
                        : 'border-[var(--border-warm)]'
                    }`}
                  >
                    {item.checked && <Check className="w-3.5 h-3.5" />}
                  </span>

                  <div>
                    <span
                      className={`text-sm sm:text-base ${
                        item.checked ? 'line-through text-[var(--text-muted)]' : ''
                      }`}
                    >
                      {(item.quantity !== null || item.unit) && (
                        <strong className="font-bold mr-1.5">
                          {[formatQuantity(item.quantity), item.unit].filter(Boolean).join(' ')}
                        </strong>
                      )}
                      <span>{item.name}</span>
                    </span>
                    {item.recipes.length > 0 && (
                      <div className="text-[11px] text-[var(--text-muted)] mt-0.5">
                        Para: {item.recipes.join(' · ')}
                      </div>
                    )}
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => removeItem(item.id)}
                  className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-red-600 cursor-pointer"
                  aria-label="Quitar de la lista"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </li>
            ))}
          </ul>

          <div className="mt-5 pt-4 border-t border-[var(--border-warm)] flex flex-wrap items-center justify-between gap-2 text-xs">
            {hasChecked ? (
              <button
                type="button"
                onClick={clearChecked}
                className="font-semibold text-[var(--accent-sage)] hover:underline cursor-pointer"
              >
                Limpiar productos tachados
              </button>
            ) : (
              <span className="text-[var(--text-muted)]">
                Toca cada ingrediente conforme lo metas al carro
              </span>
            )}

            <button
              type="button"
              onClick={() => {
                if (window.confirm('¿Vaciar toda la lista de la compra?')) clearAll();
              }}
              className="font-semibold text-red-600 hover:underline cursor-pointer"
            >
              Vaciar lista
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
