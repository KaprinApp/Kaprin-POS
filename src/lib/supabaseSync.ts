import { supabase } from './supabase';

const OFFLINE_SALES_KEY = 'kaprin_pos_offline_sales_queue';

// ၁။ အင်တာနက်လိုင်း မရှိချိန် ဘောက်ချာကို စက်ထဲ သိမ်းဆည်းခြင်း
export const saveSaleOffline = (saleData: any, items: any[]) => {
  try {
    const queue = JSON.parse(localStorage.getItem(OFFLINE_SALES_KEY) || '[]');
    queue.push({
      sale: saleData,
      items: items,
      saved_at: new Date().toISOString()
    });
    localStorage.setItem(OFFLINE_SALES_KEY, JSON.stringify(queue));
    return true;
  } catch (err) {
    console.error('Failed to save sale offline:', err);
    return false;
  }
};

// ၂။ အင်တာနက်လိုင်း ပြန်ရပါက Supabase သို့ အလိုအလျောက် ပို့ပေးခြင်း (Auto-Sync)
export const syncOfflineSales = async () => {
  if (!navigator.onLine) return;

  const rawQueue = localStorage.getItem(OFFLINE_SALES_KEY);
  if (!rawQueue) return;

  const queue = JSON.parse(rawQueue);
  if (!Array.isArray(queue) || queue.length === 0) return;

  const remainingQueue = [];

  for (const record of queue) {
    try {
      // Sales ဇယားထဲ ထည့်သွင်းခြင်း
      const { data: insertedSale, error: saleErr } = await supabase
        .from('sales')
        .insert([record.sale])
        .select()
        .single();

      if (saleErr) throw saleErr;

      // Sale Items ဇယားထဲ ထည့်သွင်းခြင်း
      if (record.items && record.items.length > 0) {
        const mappedItems = record.items.map((item: any) => ({
          ...item,
          sale_id: insertedSale.id
        }));
        const { error: itemsErr } = await supabase.from('sale_items').insert(mappedItems);
        if (itemsErr) throw itemsErr;
      }
    } catch (err) {
      console.error('Auto-sync failed for voucher:', record, err);
      remainingQueue.push(record);
    }
  }

  localStorage.setItem(OFFLINE_SALES_KEY, JSON.stringify(remainingQueue));
};

// အင်တာနက် လိုင်းပြန်တက်လာပါက အလိုအလျောက် Sync စနစ် အလုပ်လုပ်စေရန်
if (typeof window !== 'undefined') {
  window.addEventListener('online', () => {
    syncOfflineSales();
  });
}
