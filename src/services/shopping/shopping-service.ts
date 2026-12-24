import { getDatabase } from '../database/database';
import type { ShoppingList, ShoppingItem, GroceryCategory } from './shopping-types';
import { GROCERY_PRESETS } from './shopping-types';

let priceColumnEnsured = false;

async function ensurePriceColumn(): Promise<void> {
  if (priceColumnEnsured) return;
  try {
    const db = await getDatabase();
    const cols = await db.getAllAsync<{ name: string }>('PRAGMA table_info(shopping_items)');
    const hasPrice = cols.some((c) => c.name === 'estimated_price');
    if (!hasPrice) {
      await db.runAsync('ALTER TABLE shopping_items ADD COLUMN estimated_price REAL');
    }
    priceColumnEnsured = true;
  } catch (e) {
    console.warn('[ShoppingService] ensurePriceColumn:', e);
  }
}

export interface UpdateItemPayload {
  name?: string;
  category?: GroceryCategory;
  quantity?: number;
  unit?: string;
  notes?: string;
  estimatedPrice?: number | null;
}

export class ShoppingService {
  async getLists(): Promise<ShoppingList[]> {
    await ensurePriceColumn();
    const db = await getDatabase();
    const rows = await db.getAllAsync<{
      list_id: string;
      name: string;
      created_at: string;
      updated_at: string;
      sync_status: string;
    }>('SELECT * FROM shopping_lists ORDER BY updated_at DESC');

    const lists: ShoppingList[] = [];
    for (const r of rows) {
      const items = await this.getItems(r.list_id);
      lists.push({
        listId: r.list_id,
        name: r.name,
        items,
        createdAt: r.created_at,
        updatedAt: r.updated_at,
        syncStatus: r.sync_status as any,
      });
    }
    return lists;
  }

  async getItems(listId: string): Promise<ShoppingItem[]> {
    await ensurePriceColumn();
    const db = await getDatabase();
    const rows = await db.getAllAsync<{
      item_id: string;
      list_id: string;
      name: string;
      category: string;
      quantity: number;
      unit: string;
      is_checked: number;
      notes: string | null;
      estimated_price: number | null;
      updated_at: string;
    }>(
      'SELECT item_id, list_id, name, category, quantity, unit, is_checked, notes, estimated_price, updated_at FROM shopping_items WHERE list_id = ? ORDER BY is_checked ASC, updated_at DESC',
      [listId]
    );

    return rows.map((r) => ({
      itemId: r.item_id,
      listId: r.list_id,
      name: r.name,
      category: (r.category as GroceryCategory) || 'pantry',
      quantity: r.quantity,
      unit: r.unit,
      isChecked: r.is_checked === 1,
      notes: r.notes ?? undefined,
      estimatedPrice: typeof r.estimated_price === 'number' ? r.estimated_price : undefined,
      updatedAt: r.updated_at,
    }));
  }

  async createList(name: string): Promise<ShoppingList> {
    const db = await getDatabase();
    const listId = `list_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const now = new Date().toISOString();

    await db.runAsync(
      'INSERT INTO shopping_lists (list_id, name, created_at, updated_at, sync_status) VALUES (?, ?, ?, ?, ?)',
      [listId, name, now, now, 'pending']
    );

    return {
      listId,
      name,
      items: [],
      createdAt: now,
      updatedAt: now,
      syncStatus: 'pending',
    };
  }

  async renameList(listId: string, name: string): Promise<void> {
    const db = await getDatabase();
    const now = new Date().toISOString();
    await db.runAsync(
      'UPDATE shopping_lists SET name = ?, updated_at = ?, sync_status = "pending" WHERE list_id = ?',
      [name.trim(), now, listId]
    );
  }

  async deleteList(listId: string): Promise<void> {
    const db = await getDatabase();
    await db.runAsync('DELETE FROM shopping_items WHERE list_id = ?', [listId]);
    await db.runAsync('DELETE FROM shopping_lists WHERE list_id = ?', [listId]);
  }

  async addItem(
    listId: string,
    name: string,
    category: GroceryCategory = 'pantry',
    quantity: number = 1,
    unit: string = 'pcs',
    notes?: string,
    estimatedPrice?: number
  ): Promise<ShoppingItem> {
    await ensurePriceColumn();
    const db = await getDatabase();
    const itemId = `item_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const now = new Date().toISOString();

    await db.runAsync(
      `INSERT INTO shopping_items (item_id, list_id, name, category, quantity, unit, is_checked, notes, estimated_price, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?, ?)`,
      [
        itemId,
        listId,
        name.trim(),
        category,
        quantity,
        unit,
        notes?.trim() || null,
        typeof estimatedPrice === 'number' && Number.isFinite(estimatedPrice) ? estimatedPrice : null,
        now,
      ]
    );

    await db.runAsync(
      'UPDATE shopping_lists SET updated_at = ?, sync_status = "pending" WHERE list_id = ?',
      [now, listId]
    );

    return {
      itemId,
      listId,
      name: name.trim(),
      category,
      quantity,
      unit,
      isChecked: false,
      notes: notes?.trim() || undefined,
      estimatedPrice: typeof estimatedPrice === 'number' && Number.isFinite(estimatedPrice) ? estimatedPrice : undefined,
      updatedAt: now,
    };
  }

  /**
   * Smart add: if an unchecked item with the same name already exists in the list,
   * increments its quantity instead of duplicating (Bring! / Listonic parity).
   */
  async addOrIncrementItem(
    listId: string,
    name: string,
    category: GroceryCategory,
    quantity: number,
    unit: string
  ): Promise<{ item: ShoppingItem; incremented: boolean }> {
    const existing = await this.getItems(listId);
    const match = existing.find(
      (i) => !i.isChecked && i.name.trim().toLowerCase() === name.trim().toLowerCase()
    );

    if (match) {
      const nextQty = Math.round((match.quantity + quantity) * 100) / 100;
      await this.updateItemQuantity(match.itemId, nextQty);
      return {
        item: { ...match, quantity: nextQty, updatedAt: new Date().toISOString() },
        incremented: true,
      };
    }

    const added = await this.addItem(listId, name, category, quantity, unit);
    return { item: added, incremented: false };
  }

  async updateItem(itemId: string, patch: UpdateItemPayload): Promise<void> {
    await ensurePriceColumn();
    const db = await getDatabase();
    const now = new Date().toISOString();
    const fields: string[] = ['updated_at = ?'];
    const values: (string | number | null)[] = [now];

    if (patch.name !== undefined) {
      fields.push('name = ?');
      values.push(patch.name.trim());
    }
    if (patch.category !== undefined) {
      fields.push('category = ?');
      values.push(patch.category);
    }
    if (patch.quantity !== undefined) {
      fields.push('quantity = ?');
      values.push(patch.quantity);
    }
    if (patch.unit !== undefined) {
      fields.push('unit = ?');
      values.push(patch.unit);
    }
    if (patch.notes !== undefined) {
      fields.push('notes = ?');
      values.push(patch.notes.trim() || null);
    }
    if (patch.estimatedPrice !== undefined) {
      fields.push('estimated_price = ?');
      values.push(
        patch.estimatedPrice !== null && Number.isFinite(patch.estimatedPrice)
          ? patch.estimatedPrice
          : null
      );
    }

    values.push(itemId);
    await db.runAsync(`UPDATE shopping_items SET ${fields.join(', ')} WHERE item_id = ?`, values);
  }

  async restoreItem(item: ShoppingItem): Promise<void> {
    await ensurePriceColumn();
    const db = await getDatabase();
    const now = new Date().toISOString();
    await db.runAsync(
      `INSERT OR REPLACE INTO shopping_items (item_id, list_id, name, category, quantity, unit, is_checked, notes, estimated_price, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        item.itemId,
        item.listId,
        item.name,
        item.category,
        item.quantity,
        item.unit,
        item.isChecked ? 1 : 0,
        item.notes ?? null,
        item.estimatedPrice ?? null,
        now,
      ]
    );
  }

  async toggleItemChecked(itemId: string, isChecked: boolean): Promise<void> {
    const db = await getDatabase();
    const now = new Date().toISOString();
    await db.runAsync(
      'UPDATE shopping_items SET is_checked = ?, updated_at = ? WHERE item_id = ?',
      [isChecked ? 1 : 0, now, itemId]
    );
  }

  async updateItemQuantity(itemId: string, quantity: number): Promise<void> {
    if (quantity <= 0) {
      await this.deleteItem(itemId);
      return;
    }
    const db = await getDatabase();
    const now = new Date().toISOString();
    await db.runAsync(
      'UPDATE shopping_items SET quantity = ?, updated_at = ? WHERE item_id = ?',
      [quantity, now, itemId]
    );
  }

  async deleteItem(itemId: string): Promise<void> {
    const db = await getDatabase();
    await db.runAsync('DELETE FROM shopping_items WHERE item_id = ?', [itemId]);
  }

  async importPreset(listId: string, presetId: string): Promise<{ added: number; updated: number }> {
    const preset = GROCERY_PRESETS.find((p) => p.id === presetId);
    if (!preset) return { added: 0, updated: 0 };

    let added = 0;
    let updated = 0;
    for (const item of preset.items) {
      const res = await this.addOrIncrementItem(listId, item.name, item.category, item.quantity, item.unit);
      if (res.incremented) updated++;
      else added++;
    }
    return { added, updated };
  }

  async clearCheckedItems(listId: string): Promise<void> {
    const db = await getDatabase();
    await db.runAsync('DELETE FROM shopping_items WHERE list_id = ? AND is_checked = 1', [listId]);
  }
}

export const shoppingService = new ShoppingService();
