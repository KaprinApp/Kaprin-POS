import React, { createContext, useContext, useState, useEffect, useRef, useCallback } from 'react';
import {
  Product,
  SaleRecord,
  PurchaseRecord,
  IncomeRecord,
  ExpenseRecord,
  Customer,
  Supplier,
  StaffUser,
  StoreSettings,
  NavTab,
  ReportSubTab,
} from '../types';
import {
  initialProducts,
  initialSales,
  initialPurchases,
  initialIncomes,
  initialExpenses,
  initialCustomers,
  initialSuppliers,
  initialStaff,
  initialSettings,
} from '../data/mockData';
import { isSupabaseConfigured, getActiveSupabaseConfig } from '../lib/supabase';
import {
  fetchLatestCloudData,
  saveCloudData,
  subscribeToPosRealtime,
  SyncStatusType,
  FullPosData,
} from '../lib/supabaseSync';

interface AppContextType {
  currentTab: NavTab;
  setCurrentTab: (tab: NavTab) => void;
  reportSubTab: ReportSubTab;
  setReportSubTab: (subTab: ReportSubTab) => void;
  products: Product[];
  setProducts: React.Dispatch<React.SetStateAction<Product[]>>;
  sales: SaleRecord[];
  setSales: React.Dispatch<React.SetStateAction<SaleRecord[]>>;
  purchases: PurchaseRecord[];
  setPurchases: React.Dispatch<React.SetStateAction<PurchaseRecord[]>>;
  incomes: IncomeRecord[];
  setIncomes: React.Dispatch<React.SetStateAction<IncomeRecord[]>>;
  expenses: ExpenseRecord[];
  setExpenses: React.Dispatch<React.SetStateAction<ExpenseRecord[]>>;
  customers: Customer[];
  setCustomers: React.Dispatch<React.SetStateAction<Customer[]>>;
  suppliers: Supplier[];
  setSuppliers: React.Dispatch<React.SetStateAction<Supplier[]>>;
  staffList: StaffUser[];
  setStaffList: React.Dispatch<React.SetStateAction<StaffUser[]>>;
  activeStaff: StaffUser;
  setActiveStaff: (staff: StaffUser) => void;
  addStaff: (staff: Omit<StaffUser, 'id'>) => void;
  updateStaff: (id: string, staff: Partial<StaffUser>) => void;
  deleteStaff: (id: string) => { success: boolean; error?: string };
  loginWithPin: (pin: string) => { success: boolean; staff?: StaffUser; error?: string };
  settings: StoreSettings;
  setSettings: React.Dispatch<React.SetStateAction<StoreSettings>>;
  addProduct: (product: Omit<Product, 'id'>) => void;
  updateProduct: (id: string, product: Partial<Product>) => void;
  deleteProduct: (id: string) => void;
  addSaleRecord: (sale: Omit<SaleRecord, 'id'>) => void;
  updateSaleRecord: (id: string, sale: Partial<SaleRecord>) => void;
  deleteSaleRecord: (id: string) => void;
  addMultipleSaleRecords: (records: Omit<SaleRecord, 'id'>[]) => void;
  addPurchaseRecord: (purchase: Omit<PurchaseRecord, 'id'>, extraProductInfo?: Partial<Product>) => void;
  updatePurchaseRecord: (id: string, purchase: Partial<PurchaseRecord>) => void;
  deletePurchaseRecord: (id: string) => void;
  addIncomeRecord: (income: Omit<IncomeRecord, 'id'>) => void;
  addExpenseRecord: (expense: Omit<ExpenseRecord, 'id'>) => void;
  addCustomer: (cust: Omit<Customer, 'id'>) => void;
  updateCustomer: (id: string, cust: Partial<Customer>) => void;
  addSupplier: (sup: Omit<Supplier, 'id'>) => void;
  updateSupplier: (id: string, sup: Partial<Supplier>) => void;
  resetAllData: () => void;
  selectedDate: string;
  setSelectedDate: (date: string) => void;
  selectedStore: string;
  setSelectedStore: (store: string) => void;
  isStaffModalOpen: boolean;
  setIsStaffModalOpen: (open: boolean) => void;
  isHelpModalOpen: boolean;
  setIsHelpModalOpen: (open: boolean) => void;
  isPrintSettingsOpen: boolean;
  setIsPrintSettingsOpen: (open: boolean) => void;
  isSupabaseModalOpen: boolean;
  setIsSupabaseModalOpen: (open: boolean) => void;
  // Realtime Auto-Sync State & Methods
  syncStatus: SyncStatusType;
  isRealtimeActive: boolean;
  lastSyncedTime: string | null;
  remoteSyncNotification: string | null;
  setRemoteSyncNotification: (msg: string | null) => void;
  triggerManualSync: () => Promise<{ success: boolean; message: string }>;
  triggerManualPull: () => Promise<{ success: boolean; message: string }>;
  refreshSupabaseConnection: () => void;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [currentTab, setCurrentTab] = useState<NavTab>('reports');
  const [reportSubTab, setReportSubTab] = useState<ReportSubTab>('sales_purchase');
  const [selectedDate, setSelectedDate] = useState<string>('8/14/2026');
  const [selectedStore, setSelectedStore] = useState<string>('Main Store');

  const [isStaffModalOpen, setIsStaffModalOpen] = useState(false);
  const [isHelpModalOpen, setIsHelpModalOpen] = useState(false);
  const [isPrintSettingsOpen, setIsPrintSettingsOpen] = useState(false);
  const [isSupabaseModalOpen, setIsSupabaseModalOpen] = useState(false);

  // Realtime Sync Status states
  const [syncStatus, setSyncStatus] = useState<SyncStatusType>('idle');
  const [isRealtimeActive, setIsRealtimeActive] = useState<boolean>(false);
  const [lastSyncedTime, setLastSyncedTime] = useState<string | null>(null);
  const [remoteSyncNotification, setRemoteSyncNotification] = useState<string | null>(null);
  const [supabaseConfigVersion, setSupabaseConfigVersion] = useState(0);

  // Sync control refs to prevent loops and race conditions
  const isInitialMount = useRef(true);
  const isInitialFetchDone = useRef(false);
  const isRemoteUpdating = useRef(false);
  const autoSaveTimeoutRef = useRef<any>(null);

  // Ensure previous mock data is cleaned if user requested clean slate for real business records
  if (typeof window !== 'undefined') {
    const isCleanSlateDone = localStorage.getItem('pos_clean_slate_v3') === 'true';
    if (!isCleanSlateDone) {
      localStorage.removeItem('pos_products');
      localStorage.removeItem('pos_sales');
      localStorage.removeItem('pos_purchases');
      localStorage.removeItem('pos_incomes');
      localStorage.removeItem('pos_expenses');
      localStorage.removeItem('pos_customers');
      localStorage.removeItem('pos_suppliers');
      localStorage.setItem('pos_staff', JSON.stringify(initialStaff));
      localStorage.setItem('pos_active_staff', JSON.stringify(initialStaff[0]));
      localStorage.setItem('pos_clean_slate_v3', 'true');
    }
  }

  // Storage initialization
  const [products, setProducts] = useState<Product[]>(() => {
    const saved = localStorage.getItem('pos_products');
    if (saved) {
      try {
        const parsed: Product[] = JSON.parse(saved);
        return parsed;
      } catch (e) {
        return initialProducts;
      }
    }
    return initialProducts;
  });

  const [sales, setSales] = useState<SaleRecord[]>(() => {
    const saved = localStorage.getItem('pos_sales');
    return saved ? JSON.parse(saved) : initialSales;
  });

  const [purchases, setPurchases] = useState<PurchaseRecord[]>(() => {
    const saved = localStorage.getItem('pos_purchases');
    return saved ? JSON.parse(saved) : initialPurchases;
  });

  const [incomes, setIncomes] = useState<IncomeRecord[]>(() => {
    const saved = localStorage.getItem('pos_incomes');
    return saved ? JSON.parse(saved) : initialIncomes;
  });

  const [expenses, setExpenses] = useState<ExpenseRecord[]>(() => {
    const saved = localStorage.getItem('pos_expenses');
    return saved ? JSON.parse(saved) : initialExpenses;
  });

  const [customers, setCustomers] = useState<Customer[]>(() => {
    const saved = localStorage.getItem('pos_customers');
    return saved ? JSON.parse(saved) : initialCustomers;
  });

  const [suppliers, setSuppliers] = useState<Supplier[]>(() => {
    const saved = localStorage.getItem('pos_suppliers');
    return saved ? JSON.parse(saved) : initialSuppliers;
  });

  const [staffList, setStaffList] = useState<StaffUser[]>(() => {
    const saved = localStorage.getItem('pos_staff');
    if (saved) {
      try {
        let parsed: StaffUser[] = JSON.parse(saved);
        // Clean out any legacy mock cashiers (မေသူ, ကျော်ဇင်)
        parsed = parsed.filter(
          (s) =>
            !s.name.includes('မေသူ') &&
            !s.name.includes('ကျော်ဇင်') &&
            !s.id.includes('cashier')
        );

        let hasAdmin = false;
        let hasSuyee = false;
        parsed = parsed.map((s) => {
          if (s.name.toLowerCase() === 'admin') {
            hasAdmin = true;
            return { ...s, pin: s.pin === '1234' ? '9569' : s.pin || '9569' };
          }
          if (s.name.toLowerCase() === 'suyee') {
            hasSuyee = true;
            return { ...s, pin: s.pin || '5135' };
          }
          return s;
        });

        if (!hasAdmin) {
          parsed.unshift({
            id: 'staff-1',
            name: 'Admin',
            role: 'Shop Owner / Manager',
            pin: '9569',
            counter: 'ကောင်တာ ၁',
            active: true,
          });
        }
        if (!hasSuyee) {
          parsed.push({
            id: 'staff-2',
            name: 'Suyee',
            role: 'Shop Owner / Manager',
            pin: '5135',
            counter: 'ကောင်တာ ၁',
            active: false,
          });
        }
        return parsed;
      } catch (e) {
        return initialStaff;
      }
    }
    return initialStaff;
  });

  const [activeStaff, setActiveStaffState] = useState<StaffUser>(() => {
    const saved = localStorage.getItem('pos_active_staff');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (parsed.name?.toLowerCase() === 'admin') {
          return { ...parsed, pin: '9569' };
        }
        if (parsed.name?.toLowerCase() === 'suyee') {
          return { ...parsed, pin: '5135' };
        }
        return parsed;
      } catch (e) {
        return initialStaff[0];
      }
    }
    return initialStaff[0];
  });

  const [settings, setSettings] = useState<StoreSettings>(() => {
    const saved = localStorage.getItem('pos_settings');
    if (saved) {
      try {
        const parsed: StoreSettings = JSON.parse(saved);
        const fixedAddress = (parsed.address || '').replace('ဇူဝံ', 'ဓူဝံ');
        if (parsed.shopName === 'Golden Star Fashion & Trading' || !parsed.shopName) {
          return {
            ...initialSettings,
            ...parsed,
            shopName: 'Kaprin Fashion',
            phone: '09-797485135',
            address: 'အမှတ်(၂)ရပ်ကွက်၊ဆရာစံလမ်း၊အောင်ပန်းမြို့။(ဓူဝံလက်ဖက်ရည်ဆိုင်အနီး)',
            receiptHeader: 'Kaprin Fashion မှ လူကြီးမင်းတို့၏ စိတ်တိုင်းကျ ရွေးချယ်ဝယ်ယူမှုအတွက် ကျေးဇူးတင်ပါသည်',
            receiptFooter: 'ဝယ်ယူပြီးပစ္စည်း ပြန်မလဲပါ\nကျေးဇူးတင်ပါသည် နောက်လည်းကြွပါခင်ဗျာ။',
            defaultStore: 'Main Store',
          };
        }
        return {
          ...parsed,
          address: fixedAddress || 'အမှတ်(၂)ရပ်ကွက်၊ဆရာစံလမ်း၊အောင်ပန်းမြို့။(ဓူဝံလက်ဖက်ရည်ဆိုင်အနီး)',
        };
      } catch (e) {
        return initialSettings;
      }
    }
    return initialSettings;
  });

  // Local storage persistence effects
  useEffect(() => {
    localStorage.setItem('pos_products', JSON.stringify(products));
  }, [products]);

  useEffect(() => {
    localStorage.setItem('pos_sales', JSON.stringify(sales));
  }, [sales]);

  useEffect(() => {
    localStorage.setItem('pos_purchases', JSON.stringify(purchases));
  }, [purchases]);

  useEffect(() => {
    localStorage.setItem('pos_incomes', JSON.stringify(incomes));
  }, [incomes]);

  useEffect(() => {
    localStorage.setItem('pos_expenses', JSON.stringify(expenses));
  }, [expenses]);

  useEffect(() => {
    localStorage.setItem('pos_customers', JSON.stringify(customers));
  }, [customers]);

  useEffect(() => {
    localStorage.setItem('pos_suppliers', JSON.stringify(suppliers));
  }, [suppliers]);

  useEffect(() => {
    localStorage.setItem('pos_staff', JSON.stringify(staffList));
  }, [staffList]);

  useEffect(() => {
    localStorage.setItem('pos_active_staff', JSON.stringify(activeStaff));
  }, [activeStaff]);

  useEffect(() => {
    localStorage.setItem('pos_settings', JSON.stringify(settings));
  }, [settings]);

  const refreshSupabaseConnection = useCallback(() => {
    setSupabaseConfigVersion(v => v + 1);
  }, []);

  // 1. AUTO FETCH ON STARTUP & REALTIME SUBSCRIPTION
  useEffect(() => {
    const config = getActiveSupabaseConfig();
    const isConfigured = isSupabaseConfigured(config.url, config.anonKey);

    if (!isConfigured) {
      setSyncStatus('idle');
      setIsRealtimeActive(false);
      isInitialFetchDone.current = true;
      return;
    }

    let isSubscribed = true;

    const initCloudDataAndRealtime = async () => {
      setSyncStatus('fetching');
      try {
        // Auto Fetch latest POS data from Supabase
        const res = await fetchLatestCloudData();

        if (!isSubscribed) return;

        if (res.success && res.data) {
          const d = res.data;
          isRemoteUpdating.current = true;

          if (Array.isArray(d.products) && d.products.length > 0) setProducts(d.products);
          if (Array.isArray(d.sales)) setSales(d.sales);
          if (Array.isArray(d.purchases)) setPurchases(d.purchases);
          if (Array.isArray(d.incomes)) setIncomes(d.incomes);
          if (Array.isArray(d.expenses)) setExpenses(d.expenses);
          if (Array.isArray(d.customers)) setCustomers(d.customers);
          if (Array.isArray(d.suppliers)) setSuppliers(d.suppliers);
          if (Array.isArray(d.staff) && d.staff.length > 0) {
            const filtered = d.staff.filter(
              (s: StaffUser) =>
                !s.name.includes('မေသူ') &&
                !s.name.includes('ကျော်ဇင်') &&
                !s.id.includes('cashier')
            );
            setStaffList(filtered.length > 0 ? filtered : initialStaff);
          }
          if (d.settings && d.settings.shopName) setSettings(d.settings);

          setSyncStatus('synced');
          const timeStr = new Date().toLocaleTimeString('my-MM', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
          setLastSyncedTime(timeStr);

          setTimeout(() => {
            isRemoteUpdating.current = false;
          }, 400);
        } else if (res.success && !res.data) {
          // Empty cloud table - automatically push initial data to cloud
          const payload: FullPosData = {
            products,
            sales,
            purchases,
            incomes,
            expenses,
            customers,
            suppliers,
            staff: staffList,
            settings,
          };
          await saveCloudData(payload);
          setSyncStatus('synced');
          setLastSyncedTime(new Date().toLocaleTimeString('my-MM', { hour: '2-digit', minute: '2-digit' }));
        } else {
          setSyncStatus('idle');
        }
      } catch (err) {
        console.error('Initial auto fetch error:', err);
        setSyncStatus('error');
      } finally {
        isInitialFetchDone.current = true;
      }
    };

    initCloudDataAndRealtime();

    // 3. REALTIME SUBSCRIPTION FOR INSTANT UPDATES ACROSS DEVICES
    const unsubscribe = subscribeToPosRealtime(
      (remoteData, originId) => {
        if (!isSubscribed) return;

        // Flag as remote update so our auto-save doesn't echo it back
        isRemoteUpdating.current = true;

        if (Array.isArray(remoteData.products)) setProducts(remoteData.products);
        if (Array.isArray(remoteData.sales)) setSales(remoteData.sales);
        if (Array.isArray(remoteData.purchases)) setPurchases(remoteData.purchases);
        if (Array.isArray(remoteData.incomes)) setIncomes(remoteData.incomes);
        if (Array.isArray(remoteData.expenses)) setExpenses(remoteData.expenses);
        if (Array.isArray(remoteData.customers)) setCustomers(remoteData.customers);
        if (Array.isArray(remoteData.suppliers)) setSuppliers(remoteData.suppliers);
        if (Array.isArray(remoteData.staff) && remoteData.staff.length > 0) {
          const filtered = remoteData.staff.filter(
            (s: StaffUser) =>
              !s.name.includes('မေသူ') &&
              !s.name.includes('ကျော်ဇင်') &&
              !s.id.includes('cashier')
          );
          setStaffList(filtered.length > 0 ? filtered : initialStaff);
        }
        if (remoteData.settings && remoteData.settings.shopName) setSettings(remoteData.settings);

        setSyncStatus('synced');
        const timeStr = new Date().toLocaleTimeString('my-MM', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
        setLastSyncedTime(timeStr);
        setRemoteSyncNotification(`⚡ အခြားစက် (PC/Mobile) မှ ဒေတာအသစ်များကို Realtime ရရှိပါသည် (${timeStr})`);

        setTimeout(() => {
          setRemoteSyncNotification(null);
        }, 5000);

        setTimeout(() => {
          isRemoteUpdating.current = false;
        }, 500);
      },
      (realtimeStatus) => {
        if (!isSubscribed) return;
        setIsRealtimeActive(realtimeStatus === 'CONNECTED');
      }
    );

    return () => {
      isSubscribed = false;
      unsubscribe();
    };
  }, [supabaseConfigVersion]);

  // 2. AUTO SAVE ON CHANGE (DEBOUNCED BACKGROUND SYNC)
  useEffect(() => {
    // Skip on initial mount before fetch completes
    if (isInitialMount.current) {
      isInitialMount.current = false;
      return;
    }

    if (!isInitialFetchDone.current) {
      return;
    }

    // Skip if change originated from incoming remote realtime update
    if (isRemoteUpdating.current) {
      return;
    }

    const config = getActiveSupabaseConfig();
    if (!isSupabaseConfigured(config.url, config.anonKey)) {
      return;
    }

    if (autoSaveTimeoutRef.current) {
      clearTimeout(autoSaveTimeoutRef.current);
    }

    setSyncStatus('syncing');

    // Debounce 650ms so rapid actions don't spam Supabase
    autoSaveTimeoutRef.current = setTimeout(async () => {
      try {
        const payload: FullPosData = {
          products,
          sales,
          purchases,
          incomes,
          expenses,
          customers,
          suppliers,
          staff: staffList,
          settings,
        };

        const res = await saveCloudData(payload);
        if (res.success) {
          setSyncStatus('synced');
          setLastSyncedTime(new Date().toLocaleTimeString('my-MM', { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
        } else {
          setSyncStatus('error');
        }
      } catch (err) {
        console.error('Auto save error:', err);
        setSyncStatus('error');
      }
    }, 650);

    return () => {
      if (autoSaveTimeoutRef.current) {
        clearTimeout(autoSaveTimeoutRef.current);
      }
    };
  }, [products, sales, purchases, incomes, expenses, customers, suppliers, staffList, settings]);

  // Manual Trigger Functions
  const triggerManualSync = async (): Promise<{ success: boolean; message: string }> => {
    const config = getActiveSupabaseConfig();
    if (!isSupabaseConfigured(config.url, config.anonKey)) {
      return { success: false, message: 'Supabase URL နှင့် Anon Key ကို ထည့်သွင်းထားခြင်း မရှိသေးပါ' };
    }

    setSyncStatus('syncing');
    try {
      const payload: FullPosData = {
        products,
        sales,
        purchases,
        incomes,
        expenses,
        customers,
        suppliers,
        staff: staffList,
        settings,
      };

      const res = await saveCloudData(payload);
      if (res.success) {
        setSyncStatus('synced');
        const timeStr = new Date().toLocaleTimeString('my-MM', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
        setLastSyncedTime(timeStr);
        return { success: true, message: `Cloud သို့ ဒေတာအားလုံး အောင်မြင်စွာ သိမ်းဆည်းပြီးပါပြီ (${timeStr})` };
      } else {
        setSyncStatus('error');
        return { success: false, message: res.error || 'Cloud sync error' };
      }
    } catch (err: any) {
      setSyncStatus('error');
      return { success: false, message: err?.message || 'Sync failed' };
    }
  };

  const triggerManualPull = async (): Promise<{ success: boolean; message: string }> => {
    const config = getActiveSupabaseConfig();
    if (!isSupabaseConfigured(config.url, config.anonKey)) {
      return { success: false, message: 'Supabase URL နှင့် Anon Key ကို ထည့်သွင်းထားခြင်း မရှိသေးပါ' };
    }

    setSyncStatus('fetching');
    try {
      const res = await fetchLatestCloudData();
      if (res.success && res.data) {
        const d = res.data;
        isRemoteUpdating.current = true;

        if (Array.isArray(d.products)) setProducts(d.products);
        if (Array.isArray(d.sales)) setSales(d.sales);
        if (Array.isArray(d.purchases)) setPurchases(d.purchases);
        if (Array.isArray(d.incomes)) setIncomes(d.incomes);
        if (Array.isArray(d.expenses)) setExpenses(d.expenses);
        if (Array.isArray(d.customers)) setCustomers(d.customers);
        if (Array.isArray(d.suppliers)) setSuppliers(d.suppliers);
        if (Array.isArray(d.staff) && d.staff.length > 0) {
          const filtered = d.staff.filter(
            (s: StaffUser) =>
              !s.name.includes('မေသူ') &&
              !s.name.includes('ကျော်ဇင်') &&
              !s.id.includes('cashier')
          );
          setStaffList(filtered.length > 0 ? filtered : initialStaff);
        }
        if (d.settings && d.settings.shopName) setSettings(d.settings);

        setSyncStatus('synced');
        const timeStr = new Date().toLocaleTimeString('my-MM', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
        setLastSyncedTime(timeStr);

        setTimeout(() => {
          isRemoteUpdating.current = false;
        }, 500);

        return { success: true, message: `Cloud မှ ဒေတာများကို အောင်မြင်စွာ ပြန်လည်ရယူပြီးပါပြီ!` };
      } else {
        setSyncStatus('idle');
        return { success: false, message: res.error || 'Cloud data မရှိသေးပါ' };
      }
    } catch (err: any) {
      setSyncStatus('error');
      return { success: false, message: err?.message || 'Pull failed' };
    }
  };

  const setActiveStaff = (staff: StaffUser) => {
    setActiveStaffState(staff);
    setStaffList(prev =>
      prev.map(s => ({
        ...s,
        active: s.id === staff.id,
      }))
    );
  };

  const addProduct = (prod: Omit<Product, 'id'>) => {
    const newProduct: Product = {
      ...prod,
      id: 'prod-' + Date.now(),
    };
    setProducts(prev => [newProduct, ...prev]);
  };

  const updateProduct = (id: string, updated: Partial<Product>) => {
    const oldProduct = products.find(p => p.id === id);
    setProducts(prev => prev.map(p => (p.id === id ? { ...p, ...updated } : p)));

    if (!oldProduct) return;

    const newBarcode = updated.barcode !== undefined ? updated.barcode : oldProduct.barcode;
    const newName = updated.name !== undefined ? updated.name : oldProduct.name;
    const newCategory = updated.category !== undefined ? updated.category : oldProduct.category;
    const newUnit = updated.unit !== undefined ? updated.unit : oldProduct.unit;
    const newSupplier = updated.supplier !== undefined ? updated.supplier : oldProduct.supplier;
    const buyPriceChanged =
      updated.buyPrice !== undefined && updated.buyPrice !== oldProduct.buyPrice;
    const newBuyPrice = updated.buyPrice !== undefined ? updated.buyPrice : oldProduct.buyPrice;

    // Sync related purchase records (metadata only; keep historical qty/buyPrice/totalAmount accurate)
    setPurchases(prev =>
      prev.map(pur => {
        if (pur.barcode === oldProduct.barcode) {
          return {
            ...pur,
            barcode: newBarcode,
            itemName: newName,
            category: newCategory,
            unit: newUnit,
            supplier: newSupplier || pur.supplier,
          };
        }
        return pur;
      })
    );

    // Sync related sales records and recalculate grossProfit if buyPrice changed
    setSales(prev =>
      prev.map(sale => {
        if (sale.barcode === oldProduct.barcode) {
          const recalculatedProfit = buyPriceChanged
            ? Math.max(0, (sale.unitPrice - newBuyPrice) * sale.qty - sale.discount)
            : sale.grossProfit;
          return {
            ...sale,
            barcode: newBarcode,
            itemName: newName,
            category: newCategory,
            unit: newUnit,
            grossProfit: recalculatedProfit,
          };
        }
        return sale;
      })
    );
  };

  const deleteProduct = (id: string) => {
    setProducts(prev => prev.filter(p => p.id !== id));
  };

  const addSaleRecord = (sale: Omit<SaleRecord, 'id'>) => {
    const newSale: SaleRecord = {
      ...sale,
      id: 'sale-' + Date.now(),
    };
    setSales(prev => [...prev, newSale]);

    // Update stock
    setProducts(prev =>
      prev.map(p => {
        if (p.barcode === sale.barcode) {
          return { ...p, stockQty: Math.max(0, p.stockQty - sale.qty) };
        }
        return p;
      })
    );

    // Update customer credit if credit sale
    if (sale.paymentMethod === 'Credit' && sale.customerId) {
      setCustomers(prev =>
        prev.map(c => {
          if (c.id === sale.customerId) {
            return { ...c, creditBalance: c.creditBalance + sale.totalAmount };
          }
          return c;
        })
      );
    }
  };

  const addMultipleSaleRecords = (records: Omit<SaleRecord, 'id'>[]) => {
    const newRecords: SaleRecord[] = records.map((r, i) => ({
      ...r,
      id: 'sale-' + Date.now() + '-' + i,
    }));
    setSales(prev => [...prev, ...newRecords]);

    // Update stock for all
    setProducts(prev => {
      const updated = [...prev];
      records.forEach(r => {
        const idx = updated.findIndex(p => p.barcode === r.barcode);
        if (idx !== -1) {
          updated[idx] = {
            ...updated[idx],
            stockQty: Math.max(0, updated[idx].stockQty - r.qty),
          };
        }
      });
      return updated;
    });

    // Credit adjustment if needed
    const firstRec = records[0];
    if (firstRec && firstRec.paymentMethod === 'Credit' && firstRec.customerId) {
      const totalAmount = records.reduce((sum, r) => sum + r.totalAmount, 0);
      setCustomers(prev =>
        prev.map(c => {
          if (c.id === firstRec.customerId) {
            return { ...c, creditBalance: c.creditBalance + totalAmount };
          }
          return c;
        })
      );
    }
  };

  const updateSaleRecord = (id: string, updated: Partial<SaleRecord>) => {
    const oldSale = sales.find(s => s.id === id);
    if (!oldSale) return;

    const newBarcode = updated.barcode ?? oldSale.barcode;
    const newQty = updated.qty !== undefined ? Math.max(0, updated.qty) : oldSale.qty;
    const newUnitPrice =
      updated.unitPrice !== undefined ? Math.max(0, updated.unitPrice) : oldSale.unitPrice;
    const newDiscount =
      updated.discount !== undefined ? Math.max(0, updated.discount) : oldSale.discount;
    const newPaymentMethod = updated.paymentMethod ?? oldSale.paymentMethod;
    const newCustomerId = updated.customerId !== undefined ? updated.customerId : oldSale.customerId;
    const newTotalAmount = Math.max(0, newQty * newUnitPrice - newDiscount);

    const matchedProd =
      products.find(p => p.barcode === newBarcode) ||
      products.find(p => p.barcode === oldSale.barcode);
    const buyPrice = matchedProd ? matchedProd.buyPrice : 0;
    const newGrossProfit =
      updated.grossProfit !== undefined
        ? updated.grossProfit
        : Math.max(0, (newUnitPrice - buyPrice) * newQty - newDiscount);

    const newSale: SaleRecord = {
      ...oldSale,
      ...updated,
      barcode: newBarcode,
      qty: newQty,
      unitPrice: newUnitPrice,
      discount: newDiscount,
      totalAmount: newTotalAmount,
      grossProfit: newGrossProfit,
      paymentMethod: newPaymentMethod,
      customerId: newCustomerId,
    };

    setSales(prev => prev.map(s => (s.id === id ? newSale : s)));

    // Sync stock delta on products
    if (oldSale.barcode === newSale.barcode) {
      const qtyDelta = newSale.qty - oldSale.qty;
      if (qtyDelta !== 0) {
        setProducts(prev =>
          prev.map(p =>
            p.barcode === newSale.barcode
              ? { ...p, stockQty: Math.max(0, p.stockQty - qtyDelta) }
              : p
          )
        );
      }
    } else {
      setProducts(prev =>
        prev.map(p => {
          if (p.barcode === oldSale.barcode) {
            return { ...p, stockQty: p.stockQty + oldSale.qty };
          }
          if (p.barcode === newSale.barcode) {
            return { ...p, stockQty: Math.max(0, p.stockQty - newSale.qty) };
          }
          return p;
        })
      );
    }

    // Sync customer credit balance
    setCustomers(prev =>
      prev.map(c => {
        let nextBalance = c.creditBalance;
        if (oldSale.paymentMethod === 'Credit' && oldSale.customerId === c.id) {
          nextBalance = Math.max(0, nextBalance - oldSale.totalAmount);
        }
        if (newSale.paymentMethod === 'Credit' && newSale.customerId === c.id) {
          nextBalance += newSale.totalAmount;
        }
        return nextBalance !== c.creditBalance ? { ...c, creditBalance: nextBalance } : c;
      })
    );
  };

  const deleteSaleRecord = (id: string) => {
    const target = sales.find(s => s.id === id);
    if (!target) return;

    setSales(prev => prev.filter(s => s.id !== id));

    // Restore stock quantity
    setProducts(prev =>
      prev.map(p =>
        p.barcode === target.barcode
          ? { ...p, stockQty: p.stockQty + target.qty }
          : p
      )
    );

    // Reverse customer credit balance if credit sale
    if (target.paymentMethod === 'Credit' && target.customerId) {
      setCustomers(prev =>
        prev.map(c =>
          c.id === target.customerId
            ? { ...c, creditBalance: Math.max(0, c.creditBalance - target.totalAmount) }
            : c
        )
      );
    }
  };

  const addPurchaseRecord = (
    purchase: Omit<PurchaseRecord, 'id'>,
    extraProductInfo?: Partial<Product>
  ) => {
    const computedTotal = purchase.qty * purchase.buyPrice;
    const newPurchase: PurchaseRecord = {
      ...purchase,
      totalAmount: purchase.totalAmount ?? computedTotal,
      id: 'pur-' + Date.now(),
    };
    setPurchases(prev => [newPurchase, ...prev]);

    // Increase stock or create product if not exists (no wholesale auto-calculation)
    setProducts(prev => {
      const idx = prev.findIndex(p => p.barcode === purchase.barcode);
      if (idx !== -1) {
        const updated = [...prev];
        updated[idx] = {
          ...updated[idx],
          name: purchase.itemName || updated[idx].name,
          category: purchase.category || updated[idx].category,
          unit: purchase.unit || updated[idx].unit,
          supplier: purchase.supplier || updated[idx].supplier,
          stockQty: updated[idx].stockQty + purchase.qty,
          buyPrice: purchase.buyPrice,
          ...(extraProductInfo || {}),
        };
        return updated;
      } else {
        const newProduct: Product = {
          id: 'prod-' + Date.now(),
          barcode: purchase.barcode,
          name: purchase.itemName,
          category: purchase.category || 'SHIRT',
          unit: purchase.unit || 'ထည်',
          buyPrice: purchase.buyPrice,
          retailPrice: extraProductInfo?.retailPrice ?? 0,
          wholesalePrice1: extraProductInfo?.wholesalePrice1 ?? 0,
          wholesalePrice2: extraProductInfo?.wholesalePrice2 ?? 0,
          wholesalePrice3: extraProductInfo?.wholesalePrice3 ?? 0,
          stockQty: purchase.qty,
          minStockLevel: extraProductInfo?.minStockLevel || 5,
          store: purchase.store,
          supplier: purchase.supplier,
          imageUrl: extraProductInfo?.imageUrl || '',
        };
        return [newProduct, ...prev];
      }
    });

    // Update supplier debt balance if purchased on Credit
    if (newPurchase.paymentMethod === 'Credit' && newPurchase.supplier?.trim()) {
      const targetName = newPurchase.supplier.trim().toLowerCase();
      setSuppliers(prev =>
        prev.map(s =>
          s.name.trim().toLowerCase() === targetName
            ? { ...s, debtBalance: s.debtBalance + newPurchase.totalAmount }
            : s
        )
      );
    }
  };

  const updatePurchaseRecord = (id: string, updated: Partial<PurchaseRecord>) => {
    const oldPurchase = purchases.find(p => p.id === id);
    if (!oldPurchase) return;

    const newBarcode = updated.barcode !== undefined ? updated.barcode.trim() : oldPurchase.barcode;
    const newItemName = updated.itemName !== undefined ? updated.itemName.trim() : oldPurchase.itemName;
    const newCategory = updated.category !== undefined ? updated.category.trim() : oldPurchase.category;
    const newUnit = updated.unit !== undefined ? updated.unit.trim() : oldPurchase.unit;
    const newQty = updated.qty !== undefined ? Math.max(0, updated.qty) : oldPurchase.qty;
    const newBuyPrice =
      updated.buyPrice !== undefined ? Math.max(0, updated.buyPrice) : oldPurchase.buyPrice;
    const newTotalAmount = newQty * newBuyPrice;
    const newSupplier =
      updated.supplier !== undefined ? updated.supplier.trim() : oldPurchase.supplier;
    const newPaymentMethod = updated.paymentMethod ?? oldPurchase.paymentMethod;

    const newPurchase: PurchaseRecord = {
      ...oldPurchase,
      ...updated,
      barcode: newBarcode,
      itemName: newItemName,
      category: newCategory,
      unit: newUnit,
      qty: newQty,
      buyPrice: newBuyPrice,
      totalAmount: newTotalAmount,
      supplier: newSupplier,
      paymentMethod: newPaymentMethod,
    };

    setPurchases(prev => prev.map(p => (p.id === id ? newPurchase : p)));

    // Sync stock and product info
    setProducts(prev => {
      if (oldPurchase.barcode === newPurchase.barcode) {
        const qtyDelta = newPurchase.qty - oldPurchase.qty;
        return prev.map(p => {
          if (p.barcode === newPurchase.barcode) {
            return {
              ...p,
              name: newPurchase.itemName || p.name,
              category: newPurchase.category || p.category,
              unit: newPurchase.unit || p.unit,
              supplier: newPurchase.supplier || p.supplier,
              buyPrice: newPurchase.buyPrice,
              stockQty: Math.max(0, p.stockQty + qtyDelta),
            };
          }
          return p;
        });
      } else {
        return prev.map(p => {
          if (p.barcode === oldPurchase.barcode) {
            return { ...p, stockQty: Math.max(0, p.stockQty - oldPurchase.qty) };
          }
          if (p.barcode === newPurchase.barcode) {
            return {
              ...p,
              name: newPurchase.itemName || p.name,
              category: newPurchase.category || p.category,
              unit: newPurchase.unit || p.unit,
              supplier: newPurchase.supplier || p.supplier,
              buyPrice: newPurchase.buyPrice,
              stockQty: p.stockQty + newPurchase.qty,
            };
          }
          return p;
        });
      }
    });

    // Recalculate grossProfit in sales if buyPrice changed
    if (newPurchase.buyPrice !== oldPurchase.buyPrice) {
      setSales(prev =>
        prev.map(s => {
          if (s.barcode === newPurchase.barcode) {
            return {
              ...s,
              grossProfit: Math.max(
                0,
                (s.unitPrice - newPurchase.buyPrice) * s.qty - s.discount
              ),
            };
          }
          return s;
        })
      );
    }

    // Sync supplier debtBalance
    const oldSupKey = (oldPurchase.supplier || '').trim().toLowerCase();
    const newSupKey = (newPurchase.supplier || '').trim().toLowerCase();
    setSuppliers(prev =>
      prev.map(s => {
        const key = s.name.trim().toLowerCase();
        let nextDebt = s.debtBalance;
        if (oldPurchase.paymentMethod === 'Credit' && key === oldSupKey) {
          nextDebt = Math.max(0, nextDebt - oldPurchase.totalAmount);
        }
        if (newPurchase.paymentMethod === 'Credit' && key === newSupKey) {
          nextDebt += newPurchase.totalAmount;
        }
        return nextDebt !== s.debtBalance ? { ...s, debtBalance: nextDebt } : s;
      })
    );
  };

  const deletePurchaseRecord = (id: string) => {
    const target = purchases.find(p => p.id === id);
    if (!target) return;

    setPurchases(prev => prev.filter(p => p.id !== id));

    // Deduct deleted purchase quantity from inventory stock
    setProducts(prev =>
      prev.map(p =>
        p.barcode === target.barcode
          ? { ...p, stockQty: Math.max(0, p.stockQty - target.qty) }
          : p
      )
    );

    // Reverse supplier debt balance if purchased on Credit
    if (target.paymentMethod === 'Credit' && target.supplier?.trim()) {
      const targetName = target.supplier.trim().toLowerCase();
      setSuppliers(prev =>
        prev.map(s =>
          s.name.trim().toLowerCase() === targetName
            ? { ...s, debtBalance: Math.max(0, s.debtBalance - target.totalAmount) }
            : s
        )
      );
    }
  };

  const addIncomeRecord = (income: Omit<IncomeRecord, 'id'>) => {
    const newIncome: IncomeRecord = {
      ...income,
      id: 'inc-' + Date.now(),
    };
    setIncomes(prev => [newIncome, ...prev]);
  };

  const addExpenseRecord = (expense: Omit<ExpenseRecord, 'id'>) => {
    const newExpense: ExpenseRecord = {
      ...expense,
      id: 'exp-' + Date.now(),
    };
    setExpenses(prev => [newExpense, ...prev]);
  };

  const addCustomer = (cust: Omit<Customer, 'id'>) => {
    const newCust: Customer = {
      ...cust,
      id: 'cust-' + Date.now(),
    };
    setCustomers(prev => [...prev, newCust]);
  };

  const updateCustomer = (id: string, updated: Partial<Customer>) => {
    setCustomers(prev => prev.map(c => (c.id === id ? { ...c, ...updated } : c)));
  };

  const addSupplier = (sup: Omit<Supplier, 'id'>) => {
    const newSup: Supplier = {
      ...sup,
      id: 'sup-' + Date.now(),
    };
    setSuppliers(prev => [...prev, newSup]);
  };

  const updateSupplier = (id: string, updated: Partial<Supplier>) => {
    setSuppliers(prev => prev.map(s => (s.id === id ? { ...s, ...updated } : s)));
  };

  const addStaff = (staff: Omit<StaffUser, 'id'>) => {
    const newStaff: StaffUser = {
      ...staff,
      id: 'staff-' + Date.now(),
    };
    setStaffList(prev => [...prev, newStaff]);
  };

  const updateStaff = (id: string, updated: Partial<StaffUser>) => {
    setStaffList(prev =>
      prev.map(s => {
        if (s.id === id) {
          const newStaff = { ...s, ...updated };
          if (activeStaff.id === id) {
            setActiveStaffState(newStaff);
          }
          return newStaff;
        }
        return s;
      })
    );
  };

  const deleteStaff = (id: string): { success: boolean; error?: string } => {
    if (staffList.length <= 1) {
      return { success: false, error: 'အနည်းဆုံး အကောင့် ၁ ခု ရှိရပါမည်။ ဖျက်၍မရပါ!' };
    }
    setStaffList(prev => prev.filter(s => s.id !== id));
    if (activeStaff.id === id) {
      const remaining = staffList.filter(s => s.id !== id);
      if (remaining[0]) {
        setActiveStaff(remaining[0]);
      }
    }
    return { success: true };
  };

  const loginWithPin = (pin: string): { success: boolean; staff?: StaffUser; error?: string } => {
    const cleanPin = pin.trim();
    if (!cleanPin) {
      return { success: false, error: 'ကျေးဇူးပြု၍ PIN Code ရိုက်ထည့်ပါ' };
    }
    const matched = staffList.find(s => s.pin === cleanPin);
    if (matched) {
      setActiveStaff(matched);
      return { success: true, staff: matched };
    }
    return { success: false, error: 'မှားယွင်းသော PIN Code ဖြစ်ပါသည်!' };
  };

  const resetAllData = () => {
    setProducts(initialProducts);
    setSales(initialSales);
    setPurchases(initialPurchases);
    setIncomes(initialIncomes);
    setExpenses(initialExpenses);
    setCustomers(initialCustomers);
    setSuppliers(initialSuppliers);
    setStaffList(initialStaff);
    setActiveStaffState(initialStaff[0]);
    setSettings(initialSettings);
    localStorage.clear();
  };

  return (
    <AppContext.Provider
      value={{
        currentTab,
        setCurrentTab,
        reportSubTab,
        setReportSubTab,
        products,
        setProducts,
        sales,
        setSales,
        purchases,
        setPurchases,
        incomes,
        setIncomes,
        expenses,
        setExpenses,
        customers,
        setCustomers,
        suppliers,
        setSuppliers,
        staffList,
        setStaffList,
        activeStaff,
        setActiveStaff,
        addStaff,
        updateStaff,
        deleteStaff,
        loginWithPin,
        settings,
        setSettings,
        addProduct,
        updateProduct,
        deleteProduct,
        addSaleRecord,
        updateSaleRecord,
        deleteSaleRecord,
        addMultipleSaleRecords,
        addPurchaseRecord,
        updatePurchaseRecord,
        deletePurchaseRecord,
        addIncomeRecord,
        addExpenseRecord,
        addCustomer,
        updateCustomer,
        addSupplier,
        updateSupplier,
        resetAllData,
        selectedDate,
        setSelectedDate,
        selectedStore,
        setSelectedStore,
        isStaffModalOpen,
        setIsStaffModalOpen,
        isHelpModalOpen,
        setIsHelpModalOpen,
        isPrintSettingsOpen,
        setIsPrintSettingsOpen,
        isSupabaseModalOpen,
        setIsSupabaseModalOpen,
        syncStatus,
        isRealtimeActive,
        lastSyncedTime,
        remoteSyncNotification,
        setRemoteSyncNotification,
        triggerManualSync,
        triggerManualPull,
        refreshSupabaseConnection,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
};
