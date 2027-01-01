import React, { useState, useRef, useEffect } from 'react';
import {
  Search,
  Barcode,
  Trash2,
  Plus,
  Minus,
  CreditCard,
  Banknote,
  Clock,
  Printer,
  Check,
  User,
  UserPlus,
  Edit3,
  ShoppingBag,
  RotateCcw,
  Camera,
  Layers,
  ArrowRight,
  ArrowLeft,
  Zap,
  Tag,
  CheckCircle2,
  ShoppingCart,
  Receipt,
  Sparkles,
  Package,
  Bot,
  PanelRightOpen,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { Product, CartItem, SaleType, PaymentMethod } from '../types';
import { ReceiptModal } from '../components/ReceiptModal';
import {
  PosAiAssistantPanel,
  PosCartAction,
  PosPendingConfirmation,
} from '../components/PosAiAssistantPanel';

export const SalesPOSView: React.FC = () => {
  const {
    products,
    sales,
    customers,
    activeStaff,
    selectedStore,
    addMultipleSaleRecords,
    addCustomer,
    settings,
    setCurrentTab,
  } = useApp();

  const [cart, setCart] = useState<CartItem[]>([]);
  const [barcodeInput, setBarcodeInput] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>('');
  const [customCustomerName, setCustomCustomerName] = useState<string>('');
  const [saveNewCustomerPrompt, setSaveNewCustomerPrompt] = useState<boolean>(false);
  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [receiptModalOpen, setReceiptModalOpen] = useState(false);
  const [mobileTab, setMobileTab] = useState<'catalog' | 'cart' | 'ai'>('catalog');
  const [desktopRightTab, setDesktopRightTab] = useState<'cart' | 'ai'>('cart');
  const [aiPanelOpen, setAiPanelOpen] = useState(true);
  const [cameraScannerOpen, setCameraScannerOpen] = useState(false);
  const [feedbackToast, setFeedbackToast] = useState<string | null>(null);

  const [lastCompletedSale, setLastCompletedSale] = useState<{
    voucherNo: string;
    items: CartItem[];
    paymentMethod: PaymentMethod;
    totalAmount: number;
    cashTendered: number;
    changeAmount: number;
    customerName: string;
    date: string;
  } | null>(null);

  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Cash');
  const [cashTendered, setCashTendered] = useState<number>(0);
  const barcodeInputRef = useRef<HTMLInputElement>(null);

  // Auto focus barcode input on desktop
  useEffect(() => {
    barcodeInputRef.current?.focus();
  }, []);

  // Keep cart items synchronized whenever products are edited or deleted
  useEffect(() => {
    setCart((prev) => {
      if (prev.length === 0) return prev;
      let changed = false;
      const next: CartItem[] = [];

      for (const item of prev) {
        const latest = products.find((p) => p.id === item.product.id);
        if (!latest) {
          changed = true;
          continue;
        }
        let unitPrice = latest.retailPrice;
        if (item.selectedPriceType === 'လက်ကား (၅ ထည်)' || item.selectedPriceType === 'လက်ကား ၁') {
          unitPrice = latest.wholesalePrice1;
        } else if (item.selectedPriceType === 'လက်ကား (၁၀ ထည်)' || item.selectedPriceType === 'လက်ကား ၂') {
          unitPrice = latest.wholesalePrice2;
        } else if (item.selectedPriceType === 'လက်ကား (၂၀ ထည်)') {
          unitPrice = latest.wholesalePrice3 || 0;
        }
        const total = Math.max(0, item.qty * unitPrice - item.discount);
        if (
          latest !== item.product ||
          unitPrice !== item.unitPrice ||
          total !== item.total
        ) {
          changed = true;
          next.push({
            ...item,
            product: latest,
            unitPrice,
            total,
          });
        } else {
          next.push(item);
        }
      }

      return changed ? next : prev;
    });
  }, [products]);

  const categories = ['All', 'SHIRT', 'Tshirt', 'card', 'PANTS', 'ACCESSORIES'];

  const filteredProducts = products.filter((p) => {
    if (selectedCategory !== 'All' && p.category !== selectedCategory) return false;
    if (searchTerm) {
      const q = searchTerm.toLowerCase();
      return (
        p.name.toLowerCase().includes(q) ||
        p.barcode.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const showToast = (msg: string) => {
    setFeedbackToast(msg);
    setTimeout(() => {
      setFeedbackToast((prev) => (prev === msg ? null : prev));
    }, 1800);
  };

  const handleAddToCart = (
    product: Product,
    priceType: SaleType = 'လက်လီ',
    qtyToAdd: number = 1
  ) => {
    let unitPrice = product.retailPrice;
    if (priceType === 'လက်ကား (၅ ထည်)' || priceType === 'လက်ကား ၁') unitPrice = product.wholesalePrice1;
    if (priceType === 'လက်ကား (၁၀ ထည်)' || priceType === 'လက်ကား ၂') unitPrice = product.wholesalePrice2;
    if (priceType === 'လက်ကား (၂၀ ထည်)') unitPrice = product.wholesalePrice3 || 0;

    if (priceType !== 'လက်လီ' && (!unitPrice || unitPrice <= 0)) {
      showToast(`"${product.name}" အတွက် ${priceType} ဈေးနှုန်း မသတ်မှတ်ရသေးပါ။ ပြင်ဆင်ခြင်း (Inventory) တွင် ကိုယ်တိုင်ထည့်ပါ`);
      return;
    }

    setCart((prev) => {
      const existingIdx = prev.findIndex(
        (item) => item.product.id === product.id && item.selectedPriceType === priceType
      );
      if (existingIdx !== -1) {
        const updated = [...prev];
        const newQty = updated[existingIdx].qty + qtyToAdd;
        updated[existingIdx] = {
          ...updated[existingIdx],
          qty: newQty,
          total: Math.max(0, newQty * updated[existingIdx].unitPrice - updated[existingIdx].discount),
        };
        return updated;
      } else {
        return [
          ...prev,
          {
            product,
            qty: qtyToAdd,
            selectedPriceType: priceType,
            unitPrice,
            discount: 0,
            total: Math.max(0, qtyToAdd * unitPrice),
          },
        ];
      }
    });

    showToast(`"${product.name}" (${qtyToAdd} ${product.unit} - ${priceType}) ထည့်ပြီးပါပြီ`);
  };

  // Sell specific single product by opening the Slip / Checkout modal for editing
  const handleDirectSingleProductSale = (product: Product) => {
    let updatedCart = [...cart];
    const existingIdx = updatedCart.findIndex(
      (item) => item.product.id === product.id && item.selectedPriceType === 'လက်လီ'
    );

    if (existingIdx !== -1) {
      updatedCart[existingIdx] = {
        ...updatedCart[existingIdx],
        qty: updatedCart[existingIdx].qty + 1,
        total: Math.max(
          0,
          (updatedCart[existingIdx].qty + 1) * updatedCart[existingIdx].unitPrice -
            updatedCart[existingIdx].discount
        ),
      };
    } else {
      updatedCart.push({
        product,
        qty: 1,
        selectedPriceType: 'လက်လီ',
        unitPrice: product.retailPrice,
        discount: 0,
        total: product.retailPrice,
      });
    }

    setCart(updatedCart);
    const newTotal = updatedCart.reduce((sum, it) => sum + it.total, 0);
    setPaymentMethod('Cash');
    setCashTendered(newTotal);
    setPaymentModalOpen(true);
  };

  const handleBarcodeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!barcodeInput.trim()) return;

    const matched = products.find(
      (p) => p.barcode.toLowerCase() === barcodeInput.trim().toLowerCase()
    );

    if (matched) {
      handleAddToCart(matched, 'လက်လီ');
      setBarcodeInput('');
    } else {
      alert(`Barcode "${barcodeInput}" ဖြင့် ပစ္စည်း ရှာမတွေ့ပါ!`);
      setBarcodeInput('');
    }
  };

  const updateCartQty = (idx: number, newQty: number) => {
    if (newQty <= 0) {
      removeFromCart(idx);
      return;
    }
    setCart((prev) => {
      const updated = [...prev];
      updated[idx] = {
        ...updated[idx],
        qty: newQty,
        total: newQty * updated[idx].unitPrice - updated[idx].discount,
      };
      return updated;
    });
  };

  const updatePriceType = (idx: number, type: SaleType) => {
    const targetItem = cart[idx];
    if (!targetItem) return;
    const prod = targetItem.product;
    let price = prod.retailPrice;
    if (type === 'လက်ကား (၅ ထည်)' || type === 'လက်ကား ၁') price = prod.wholesalePrice1;
    if (type === 'လက်ကား (၁၀ ထည်)' || type === 'လက်ကား ၂') price = prod.wholesalePrice2;
    if (type === 'လက်ကား (၂၀ ထည်)') price = prod.wholesalePrice3 || 0;

    if (type !== 'လက်လီ' && (!price || price <= 0)) {
      showToast(`"${prod.name}" အတွက် ${type} ဈေးနှုန်း မသတ်မှတ်ရသေးပါ။ ပြင်ဆင်ခြင်း (Inventory) တွင် ကိုယ်တိုင်ထည့်ပါ`);
      return;
    }

    setCart((prev) => {
      const updated = [...prev];
      if (!updated[idx]) return prev;
      updated[idx] = {
        ...updated[idx],
        selectedPriceType: type,
        unitPrice: price,
        total: Math.max(0, updated[idx].qty * price - updated[idx].discount),
      };
      return updated;
    });
  };

  const updateDiscount = (idx: number, discountAmount: number) => {
    setCart((prev) => {
      const updated = [...prev];
      const safeDiscount = Math.max(0, discountAmount || 0);
      updated[idx] = {
        ...updated[idx],
        discount: safeDiscount,
        total: Math.max(0, updated[idx].qty * updated[idx].unitPrice - safeDiscount),
      };
      return updated;
    });
  };

  const removeFromCart = (idx: number) => {
    setCart((prev) => prev.filter((_, i) => i !== idx));
  };

  const clearCart = () => {
    if (cart.length === 0) return;
    if (window.confirm('ခြင်းတောင်းထဲရှိ ပစ္စည်းအားလုံးကို ဖျက်ရန် သေချာပါသလား?')) {
      setCart([]);
    }
  };

  const totalCartQty = cart.reduce((sum, item) => sum + item.qty, 0);
  const totalCartAmount = cart.reduce((sum, item) => sum + item.total, 0);
  const totalCartDiscount = cart.reduce((sum, item) => sum + item.discount, 0);

  const getCartItemQty = (productId: string) => {
    return cart
      .filter((item) => item.product.id === productId)
      .reduce((sum, item) => sum + item.qty, 0);
  };

  // Open the primary Checkout/Payment Modal
  const handleOpenPayment = (method: PaymentMethod = 'Cash') => {
    if (cart.length === 0) {
      alert('ကျေးဇူးပြု၍ အရောင်းတင်မည့် ပစ္စည်းများကို ဦးစွာ ရွေးချယ်ပါ!');
      return;
    }
    setPaymentMethod(method);
    setCashTendered(totalCartAmount);
    setPaymentModalOpen(true);
  };

  // Instant 1-Click Cash Sale for all items in Cart
  const handleDirectQuickCashSale = () => {
    if (cart.length === 0) {
      alert('ကျေးဇူးပြု၍ အရောင်းတင်မည့် ပစ္စည်းများကို ဦးစွာ ရွေးချယ်ပါ!');
      return;
    }
    executeCustomSale(cart, 'Cash', totalCartAmount);
  };

  const executeCustomSale = (
    itemsToSell: CartItem[],
    chosenMethod: PaymentMethod,
    tendered: number
  ) => {
    if (itemsToSell.length === 0) return;

    const totalAmt = itemsToSell.reduce((sum, it) => sum + it.total, 0);
    const today = new Date();
    const formattedDate = `${String(today.getMonth() + 1).padStart(2, '0')}/${String(
      today.getDate()
    ).padStart(2, '0')}/${today.getFullYear()}`;
    const voucherNo = `V.${today.getFullYear()}${String(today.getMonth() + 1).padStart(
      2,
      '0'
    )}${String(today.getDate()).padStart(2, '0')}.${Math.floor(1000 + Math.random() * 9000)}`;

    const matchedCustomer = customers.find(
      (c) =>
        c.id === selectedCustomerId ||
        (customCustomerName.trim() &&
          c.name.trim().toLowerCase() === customCustomerName.trim().toLowerCase())
    );

    let finalCustomerId: string | undefined = matchedCustomer
      ? matchedCustomer.id
      : selectedCustomerId || undefined;

    let finalCustomerName: string = customCustomerName.trim()
      ? customCustomerName.trim()
      : matchedCustomer
      ? matchedCustomer.name
      : 'လက်လီဝယ်ယူသူ (General Customer)';

    // If new custom customer name provided and either credit sale or user checked "save new customer"
    if (!matchedCustomer && customCustomerName.trim() && (saveNewCustomerPrompt || chosenMethod === 'Credit')) {
      const generatedCustId = 'cust-' + Date.now();
      addCustomer({
        name: customCustomerName.trim(),
        phone: '',
        address: '',
        creditBalance: chosenMethod === 'Credit' ? totalAmt : 0,
        bonusPoints: 0,
      });
      finalCustomerId = generatedCustId;
    }

    const saleRecords = itemsToSell.map((item) => {
      const grossProfit =
        (item.unitPrice - item.product.buyPrice) * item.qty - item.discount;

      return {
        date: formattedDate,
        voucherNo,
        barcode: item.product.barcode,
        itemName: item.product.name,
        category: item.product.category,
        qty: item.qty,
        unit: item.product.unit,
        unitPrice: item.unitPrice,
        discount: item.discount,
        totalAmount: item.total,
        grossProfit: Math.max(0, grossProfit),
        saleType: item.selectedPriceType,
        store: selectedStore,
        cashier: activeStaff?.name || 'Admin',
        paymentMethod: chosenMethod,
        customerId: finalCustomerId,
        customerName: finalCustomerName,
      };
    });

    addMultipleSaleRecords(saleRecords);

    setLastCompletedSale({
      voucherNo,
      items: [...itemsToSell],
      paymentMethod: chosenMethod,
      totalAmount: totalAmt,
      cashTendered: chosenMethod === 'Cash' ? tendered : totalAmt,
      changeAmount:
        chosenMethod === 'Cash' ? Math.max(0, tendered - totalAmt) : 0,
      customerName: finalCustomerName,
      date: formattedDate,
    });

    setPaymentModalOpen(false);
    setCart([]);
    setReceiptModalOpen(true);
    showToast('✅ အရောင်းစာရင်း အောင်မြင်စွာ တင်ပြီးပါပြီ!');
  };

  const handleConfirmModalSale = () => {
    if (cart.length === 0) {
      alert('စလစ်တွင် ပစ္စည်းမရှိတော့ပါ! ကျေးဇူးပြု၍ ပစ္စည်း ရွေးချယ်ပါ။');
      setPaymentModalOpen(false);
      return;
    }
    if (paymentMethod === 'Cash' && cashTendered < totalCartAmount) {
      if (
        !window.confirm(
          `ပေးငွေ (${cashTendered.toLocaleString()} Ks) သည် ကျသင့်ငွေ (${totalCartAmount.toLocaleString()} Ks) ထက် နည်းနေပါသည်။ အရောင်းတင်မည်မှာ သေချာပါသလား?`
        )
      ) {
        return;
      }
    }
    executeCustomSale(cart, paymentMethod, cashTendered);
  };

  const handleApplyAiCartActions = (actions: PosCartAction[]) => {
    if (!actions || actions.length === 0) return;

    setCart((prev) => {
      const next = [...prev];

      for (const action of actions) {
        if (action.type === 'add_to_cart') {
          const product = products.find((p) => p.id === action.productId);
          if (!product) continue;

          const priceType: SaleType = (action.priceType as SaleType) || 'လက်လီ';
          let unitPrice = product.retailPrice;
          if (priceType === 'လက်ကား (၅ ထည်)' || priceType === 'လက်ကား ၁') {
            unitPrice = product.wholesalePrice1;
          } else if (priceType === 'လက်ကား (၁၀ ထည်)' || priceType === 'လက်ကား ၂') {
            unitPrice = product.wholesalePrice2;
          } else if (priceType === 'လက်ကား (၂၀ ထည်)') {
            unitPrice = product.wholesalePrice3 || 0;
          }

          if (priceType !== 'လက်လီ' && (!unitPrice || unitPrice <= 0)) {
            continue;
          }

          const existingIdx = next.findIndex(
            (item) => item.product.id === product.id && item.selectedPriceType === priceType
          );

          if (existingIdx !== -1) {
            const newQty = next[existingIdx].qty + action.quantity;
            next[existingIdx] = {
              ...next[existingIdx],
              qty: newQty,
              total: Math.max(0, newQty * next[existingIdx].unitPrice - next[existingIdx].discount),
            };
          } else {
            next.push({
              product,
              qty: action.quantity,
              selectedPriceType: priceType,
              unitPrice,
              discount: 0,
              total: Math.max(0, action.quantity * unitPrice),
            });
          }
        } else if (action.type === 'remove_from_cart') {
          const idx = next.findIndex(
            (item) =>
              item.product.id === action.productId &&
              (!action.priceType || item.selectedPriceType === action.priceType)
          );
          const fallbackIdx =
            idx !== -1 ? idx : next.findIndex((item) => item.product.id === action.productId);

          if (fallbackIdx !== -1) {
            const target = next[fallbackIdx];
            const remainingQty = target.qty - action.quantity;
            if (remainingQty <= 0) {
              next.splice(fallbackIdx, 1);
            } else {
              next[fallbackIdx] = {
                ...target,
                qty: remainingQty,
                total: Math.max(0, remainingQty * target.unitPrice - target.discount),
              };
            }
          }
        }
      }

      return next;
    });

    const lastAction = actions[actions.length - 1];
    if (lastAction.type === 'add_to_cart') {
      showToast(`AI Assistant: "${lastAction.productName}" (${lastAction.quantity}) Cart ထဲထည့်ပြီးပါပြီ`);
    } else if (lastAction.type === 'remove_from_cart') {
      showToast(`AI Assistant: "${lastAction.productName}" ကို Cart မှ ဖယ်ရှားပြီးပါပြီ`);
    }
  };

  const handleConfirmAiAction = (confirmation: PosPendingConfirmation) => {
    if (confirmation.action === 'clear_cart') {
      setCart([]);
      showToast('AI Assistant: ခြင်းတောင်း ရှင်းလင်းပြီးပါပြီ');
    } else if (confirmation.action === 'complete_checkout') {
      if (cart.length === 0) {
        showToast('ခြင်းတောင်းထဲတွင် ပစ္စည်းမရှိပါ');
        return;
      }
      const method: PaymentMethod = confirmation.paymentMethod || 'Cash';
      const tendered =
        method === 'Cash'
          ? confirmation.cashTenderedMMK ?? totalCartAmount
          : totalCartAmount;
      executeCustomSale(cart, method, tendered);
    }
  };

  // Keyboard shortcut (F9 or Ctrl+Enter to sell)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'F9' || (e.ctrlKey && e.key === 'Enter')) {
        e.preventDefault();
        if (cart.length > 0) {
          handleOpenPayment('Cash');
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [cart, totalCartAmount]);

  const cashShortcuts = [
    { label: 'Exact (အတိအကျ)', value: totalCartAmount },
    { label: '10,000', value: 10000 },
    { label: '20,000', value: 20000 },
    { label: '30,000', value: 30000 },
    { label: '50,000', value: 50000 },
    { label: '100,000', value: 100000 },
    { label: '200,000', value: 200000 },
    { label: '500,000', value: 500000 },
  ];

  return (
    <div
      id="sales-pos-terminal"
      className="flex-1 flex flex-col md:flex-row h-full bg-[#f8f9fa] overflow-hidden select-none pb-20 md:pb-0 relative"
    >
      {/* Toast Feedback Notification */}
      {feedbackToast && (
        <div className="fixed top-14 left-1/2 -translate-x-1/2 z-50 bg-gray-900 text-white px-4 py-2 rounded-full shadow-2xl text-xs font-bold flex items-center space-x-2 animate-in fade-in slide-in-from-top-2 border border-gray-700">
          <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          <span>{feedbackToast}</span>
        </div>
      )}

      {/* Mobile Top View Switcher */}
      <div className="md:hidden flex items-center bg-white border-b border-gray-200 p-2 gap-1.5 shrink-0 justify-around z-10 shadow-xs">
        <button
          onClick={() => setMobileTab('catalog')}
          className={`flex-1 py-2 px-2 text-xs font-bold rounded-lg flex items-center justify-center space-x-1 transition-all cursor-pointer whitespace-nowrap ${
            mobileTab === 'catalog'
              ? 'bg-[#ff6600] text-white shadow-xs'
              : 'text-gray-700 bg-gray-100 hover:bg-gray-200'
          }`}
        >
          <Layers className="w-3.5 h-3.5 shrink-0" />
          <span>ပစ္စည်းများ</span>
        </button>
        <button
          onClick={() => setMobileTab('cart')}
          className={`flex-1 py-2 px-2 text-xs font-bold rounded-lg flex items-center justify-center space-x-1 transition-all cursor-pointer whitespace-nowrap ${
            mobileTab === 'cart'
              ? 'bg-[#ff6600] text-white shadow-xs'
              : 'text-gray-700 bg-gray-100 hover:bg-gray-200'
          }`}
        >
          <ShoppingCart className="w-3.5 h-3.5 shrink-0" />
          <span>ခြင်း ({cart.length})</span>
        </button>
        <button
          onClick={() => setMobileTab('ai')}
          className={`flex-1 py-2 px-2 text-xs font-bold rounded-lg flex items-center justify-center space-x-1 transition-all cursor-pointer whitespace-nowrap ${
            mobileTab === 'ai'
              ? 'bg-gray-900 text-white shadow-xs'
              : 'text-gray-700 bg-gray-100 hover:bg-gray-200'
          }`}
        >
          <Bot className="w-3.5 h-3.5 shrink-0" />
          <span>AI Assistant</span>
        </button>
      </div>

      {/* Left Area: Product Selector & Barcode Scanner */}
      <div
        className={`flex-1 min-w-0 flex-col border-r border-gray-300 p-2.5 md:p-3 overflow-hidden ${
          mobileTab !== 'catalog' ? 'hidden md:flex' : 'flex'
        }`}
      >
        {/* Barcode & Search Controls */}
        <div className="bg-white p-2.5 md:p-3 rounded-xl border border-gray-200 shadow-xs mb-2 md:mb-3 space-y-2 shrink-0">
          <form onSubmit={handleBarcodeSubmit} className="flex items-center space-x-1.5 md:space-x-2">
            <div className="relative flex-1">
              <input
                ref={barcodeInputRef}
                id="pos-barcode-input"
                type="text"
                value={barcodeInput}
                onChange={(e) => setBarcodeInput(e.target.value)}
                placeholder="Barcode ရိုက်ထည့်ပါ သို့မဟုတ် Scan ဖတ်ပါ..."
                className="w-full bg-gray-50 border border-gray-300 rounded-lg px-3 py-2 pl-9 font-mono text-xs md:text-sm text-gray-900 focus:bg-white focus:outline-none focus:border-[#ff6600]"
              />
              <Barcode className="w-4 h-4 text-gray-500 absolute left-2.5 top-2.5" />
            </div>

            {/* Camera Barcode Trigger */}
            <button
              type="button"
              onClick={() => setCameraScannerOpen(true)}
              className="p-2.5 bg-gray-100 hover:bg-gray-200 border border-gray-300 text-gray-700 rounded-lg cursor-pointer transition-colors"
              title="Camera Barcode Scanner"
            >
              <Camera className="w-4 h-4 text-gray-800" />
            </button>

            <button
              type="submit"
              className="bg-[#ff6600] hover:bg-[#e65c00] text-white text-xs font-bold px-4 py-2 rounded-lg shadow-xs cursor-pointer shrink-0 transition-colors"
            >
              Scan
            </button>
          </form>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center space-y-1.5 sm:space-y-0 sm:space-x-2">
            <div className="relative flex-1">
              <input
                id="pos-product-search"
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="ပစ္စည်းအမည် / Barcode ဖြင့် ရှာရန်..."
                className="w-full bg-gray-50 border border-gray-300 rounded-lg px-3 py-1.5 pl-8 text-xs text-gray-800 focus:bg-white focus:outline-none focus:border-[#ff6600]"
              />
              <Search className="w-3.5 h-3.5 text-gray-400 absolute left-2.5 top-2" />
            </div>

            {/* Category Filter Pills */}
            <div className="flex items-center space-x-1 overflow-x-auto py-0.5 scrollbar-none">
              {categories.map((cat) => (
                <button
                  key={cat}
                  onClick={() => setSelectedCategory(cat)}
                  className={`text-[11px] px-2.5 py-1 rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                    selectedCategory === cat
                      ? 'bg-gray-800 text-white font-bold'
                      : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                  }`}
                >
                  {cat === 'All' ? 'အားလုံး' : cat}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Product Catalog Grid */}
        <div className="flex-1 overflow-y-auto pr-0.5 pb-2">
          {filteredProducts.length === 0 ? (
            <div className="h-full min-h-[300px] flex flex-col items-center justify-center p-6 text-center bg-gray-50/80 border-2 border-dashed border-gray-200 rounded-2xl">
              <div className="w-14 h-14 rounded-2xl bg-orange-100 text-[#ff6600] flex items-center justify-center mb-3">
                <Package className="w-7 h-7" />
              </div>
              <h3 className="font-bold text-gray-800 text-sm mb-1">
                {searchTerm ? 'ရှာဖွေမှုနှင့် ကိုက်ညီသော ပစ္စည်းမရှိပါ' : 'ကုန်ပစ္စည်း မရှိသေးပါ'}
              </h3>
              <p className="text-xs text-gray-500 max-w-sm mb-4">
                {searchTerm
                  ? 'အခြား Barcode သို့မဟုတ် အမည်ဖြင့် ထပ်မံရှာဖွေကြည့်ပါ'
                  : 'စနစ်ထဲသို့ ဆိုင်ရှိ အဝတ်အထည်နှင့် ကုန်ပစ္စည်းအသစ်များကို ထည့်သွင်းနိုင်ပါပြီ'}
              </p>
              <button
                type="button"
                onClick={() => setCurrentTab('edit')}
                className="px-4 py-2 bg-[#ff6600] hover:bg-[#e65c00] text-white font-bold text-xs rounded-xl shadow-xs flex items-center space-x-1.5 cursor-pointer transition-all active:scale-95"
              >
                <Plus className="w-4 h-4" />
                <span>ကုန်ပစ္စည်းအသစ် ထည့်သွင်းရန်</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-2.5">
              {filteredProducts.map((prod) => {
                const inCartQty = getCartItemQty(prod.id);
                return (
                  <div
                    key={prod.id}
                    className={`bg-white border rounded-xl p-2.5 flex flex-col justify-between shadow-2xs hover:shadow-md transition-all group relative ${
                      inCartQty > 0
                        ? 'border-[#ff6600] ring-2 ring-[#ff6600]/30 bg-orange-50/20'
                        : 'border-gray-200 hover:border-gray-400'
                    }`}
                  >
                    {/* Product Info (Clicking info adds to cart) */}
                    <div
                      onClick={() => handleAddToCart(prod, 'လက်လီ')}
                      className="cursor-pointer flex-1 flex flex-col justify-between"
                    >
                      <div>
                        {/* Top Bar: Barcode and Stock */}
                        <div className="flex justify-between items-start mb-1.5">
                          <span className="text-[9px] bg-gray-100 text-gray-600 px-1.5 py-0.5 rounded font-mono">
                            {prod.barcode}
                          </span>
                          <span
                            className={`text-[9px] px-1.5 py-0.5 rounded font-semibold ${
                              prod.stockQty > 5
                                ? 'bg-green-100 text-green-700'
                                : prod.stockQty > 0
                                ? 'bg-amber-100 text-amber-700'
                                : 'bg-red-100 text-red-700'
                            }`}
                          >
                            {prod.stockQty} {prod.unit}
                          </span>
                        </div>

                        {/* Product Image Thumbnail */}
                        {prod.imageUrl ? (
                          <div className="w-full h-24 sm:h-28 bg-gray-50 rounded-lg overflow-hidden mb-1.5 border border-gray-100">
                            <img
                              src={prod.imageUrl}
                              alt={prod.name}
                              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                              referrerPolicy="no-referrer"
                            />
                          </div>
                        ) : (
                          <div className="w-full h-16 sm:h-20 bg-gray-50 rounded-lg flex items-center justify-center mb-1.5 border border-dashed border-gray-200 text-gray-300">
                            <Package className="w-6 h-6" />
                          </div>
                        )}

                        <h4 className="font-bold text-xs text-gray-900 line-clamp-2 group-hover:text-[#ff6600]">
                          {prod.name}
                        </h4>
                        <div className="text-[10px] text-gray-400 mt-0.5">{prod.category}</div>
                      </div>

                      {/* Prices Overview */}
                      <div className="mt-2 space-y-1">
                        <div className="flex items-baseline justify-between">
                          <div className="text-[10px] text-gray-500 font-medium">လက်လီ:</div>
                          <div className="font-bold text-xs sm:text-sm text-gray-900 font-mono">
                            {prod.retailPrice.toLocaleString()} Ks
                          </div>
                        </div>

                        <div className="flex items-center justify-between text-[10px] text-blue-700 bg-blue-50/70 px-1.5 py-0.5 rounded">
                          <span>လက်ကား ၅ထည်:</span>
                          <span className="font-mono font-bold">
                            {prod.wholesalePrice1 > 0 ? `${prod.wholesalePrice1.toLocaleString()} Ks` : '-'}
                          </span>
                        </div>

                        <div className="flex items-center justify-between text-[10px] text-purple-700 bg-purple-50/70 px-1.5 py-0.5 rounded">
                          <span>လက်ကား ၁၀ထည်:</span>
                          <span className="font-mono font-bold">
                            {prod.wholesalePrice2 > 0 ? `${prod.wholesalePrice2.toLocaleString()} Ks` : '-'}
                          </span>
                        </div>

                        <div className="flex items-center justify-between text-[10px] text-emerald-700 bg-emerald-50/70 px-1.5 py-0.5 rounded">
                          <span>လက်ကား ၂၀ထည်:</span>
                          <span className="font-mono font-bold">
                            {(prod.wholesalePrice3 || 0) > 0 ? `${(prod.wholesalePrice3 || 0).toLocaleString()} Ks` : '-'}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Direct Action Buttons on Card (Retail & Wholesale 5/10/20 pcs) */}
                    <div className="mt-2.5 pt-2 border-t border-gray-100 space-y-1.5">
                      <div className="grid grid-cols-2 gap-1">
                        <button
                          onClick={() => handleAddToCart(prod, 'လက်လီ', 1)}
                          className="py-1 px-1.5 bg-orange-50 hover:bg-orange-100 text-[#ff6600] font-bold text-[10px] sm:text-[11px] rounded-lg flex items-center justify-center space-x-1 cursor-pointer transition-colors active:scale-95"
                          title="လက်လီ ၁ ထည် ထည့်မည်"
                        >
                          <Plus className="w-3 h-3" />
                          <span>+1 လက်လီ</span>
                        </button>

                        <button
                          onClick={() => handleDirectSingleProductSale(prod)}
                          className="py-1 px-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[10px] sm:text-[11px] rounded-lg flex items-center justify-center space-x-1 cursor-pointer transition-colors shadow-xs active:scale-95"
                          title="၁ ချက်နှိပ်ပြီး ချက်ချင်းရောင်းမည်"
                        >
                          <Zap className="w-3 h-3" />
                          <span>ရောင်းမည်</span>
                        </button>
                      </div>

                      {/* Quick Wholesale 5 / 10 / 20 Add Buttons */}
                      <div className="grid grid-cols-3 gap-1">
                        <button
                          onClick={() => handleAddToCart(prod, 'လက်ကား (၅ ထည်)', 5)}
                          className="py-1 px-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold text-[9px] rounded-lg flex items-center justify-center cursor-pointer transition-colors active:scale-95 border border-blue-200"
                          title="လက်ကား ၅ ထည် ထည့်မည်"
                        >
                          <span>+5 ထည်</span>
                        </button>

                        <button
                          onClick={() => handleAddToCart(prod, 'လက်ကား (၁၀ ထည်)', 10)}
                          className="py-1 px-1 bg-purple-50 hover:bg-purple-100 text-purple-700 font-bold text-[9px] rounded-lg flex items-center justify-center cursor-pointer transition-colors active:scale-95 border border-purple-200"
                          title="လက်ကား ၁၀ ထည် ထည့်မည်"
                        >
                          <span>+10 ထည်</span>
                        </button>

                        <button
                          onClick={() => handleAddToCart(prod, 'လက်ကား (၂၀ ထည်)', 20)}
                          className="py-1 px-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-bold text-[9px] rounded-lg flex items-center justify-center cursor-pointer transition-colors active:scale-95 border border-emerald-200"
                          title="လက်ကား ၂၀ ထည် ထည့်မည်"
                        >
                          <span>+20 ထည်</span>
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Mobile Sticky Floating Cart Bar (When in Catalog Tab) */}
        {cart.length > 0 && (
          <div className="md:hidden mt-2 pt-1 shrink-0 z-20">
            <div className="bg-gray-900 text-white p-3 rounded-2xl shadow-2xl flex items-center justify-between border border-gray-700">
              <div
                onClick={() => setMobileTab('cart')}
                className="cursor-pointer flex-1"
              >
                <div className="flex items-center space-x-1.5 text-xs text-gray-300">
                  <ShoppingCart className="w-4 h-4 text-orange-400" />
                  <span>ခြင်းတောင်း: <strong className="text-white">{totalCartQty} ခု</strong></span>
                </div>
                <div className="font-mono text-base font-black text-emerald-400">
                  {totalCartAmount.toLocaleString()} Ks
                </div>
              </div>

              <button
                id="btn-mobile-sell-now"
                onClick={() => handleOpenPayment('Cash')}
                className="bg-[#ff6600] hover:bg-[#e65c00] text-white font-black text-xs py-2.5 px-4 rounded-xl shadow-lg flex items-center space-x-1.5 cursor-pointer active:scale-95 transition-all shrink-0"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>အရောင်းတင်မည် →</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Right Area: Checkout Cart & Voucher Slip */}
      <div
        className={`w-full md:w-96 lg:w-[350px] xl:w-[375px] bg-white flex-col h-full shadow-xl shrink-0 ${
          mobileTab === 'cart' ? 'flex' : 'hidden'
        } ${desktopRightTab === 'cart' ? 'md:flex' : 'md:hidden'} lg:flex`}
      >
        {/* Cart Header */}
        <div className="p-2.5 md:p-3 bg-gray-100 border-b border-gray-300 flex items-center justify-between shrink-0">
          <div className="flex items-center space-x-2">
            <button
              onClick={() => setMobileTab('catalog')}
              className="md:hidden text-gray-600 hover:text-gray-900 p-1 mr-1 rounded-lg bg-gray-200"
              title="ပစ္စည်းများသို့ ပြန်သွားရန်"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <ShoppingCart className="w-4 h-4 text-[#ff6600]" />
            <h3 className="font-bold text-xs md:text-sm text-gray-900">
              အရောင်းဘောက်ချာ ({cart.length} မျိုး)
            </h3>
          </div>

          <div className="flex items-center space-x-2">
            <button
              type="button"
              onClick={() => setDesktopRightTab('ai')}
              className="hidden md:inline-flex lg:hidden items-center space-x-1 px-2 py-1 text-[11px] font-semibold bg-white border border-gray-300 rounded-lg text-gray-800 hover:border-[#ff6600] cursor-pointer whitespace-nowrap shrink-0"
            >
              <Bot className="w-3.5 h-3.5 text-[#ff6600]" />
              <span>AI Assistant</span>
            </button>
            <button
              onClick={() => setMobileTab('catalog')}
              className="md:hidden text-xs text-[#ff6600] font-semibold underline"
            >
              + ပစ္စည်းထပ်ထည့်ရန်
            </button>
            <button
              onClick={clearCart}
              disabled={cart.length === 0}
              className="text-xs text-gray-500 hover:text-red-600 disabled:opacity-30 flex items-center space-x-1 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>ရှင်းမည်</span>
            </button>
          </div>
        </div>

        {/* Customer Selector */}
        <div className="p-2.5 bg-gray-50 border-b border-gray-200 shrink-0 space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <div className="flex items-center space-x-1 font-semibold text-gray-700">
              <User className="w-3.5 h-3.5 text-[#ff6600]" />
              <span>ဝယ်ယူသူ (Customer):</span>
            </div>
            {selectedCustomerId ? (
              <span className="text-[10px] font-bold text-emerald-700 bg-emerald-100 px-1.5 py-0.5 rounded">
                ✓ ရွေးချယ်ပြီး
              </span>
            ) : customCustomerName.trim() ? (
              <span className="text-[10px] font-bold text-blue-700 bg-blue-100 px-1.5 py-0.5 rounded">
                ✏️ စိတ်ကြိုက်
              </span>
            ) : null}
          </div>

          <div className="space-y-1">
            {/* Direct custom name text input with datalist */}
            <div className="relative">
              <input
                id="input-cart-customer-name"
                type="text"
                list="pos-cart-customers-list"
                placeholder="ဖောက်သည်အမည် ရိုက်ထည့်ပါ (သို့) ရွေးပါ..."
                value={customCustomerName}
                onChange={(e) => {
                  const val = e.target.value;
                  setCustomCustomerName(val);
                  const matched = customers.find(
                    (c) => c.name.trim().toLowerCase() === val.trim().toLowerCase()
                  );
                  if (matched) {
                    setSelectedCustomerId(matched.id);
                  } else {
                    setSelectedCustomerId('');
                  }
                }}
                className="w-full bg-white border border-gray-300 rounded-lg px-2.5 py-1.5 text-xs text-gray-900 placeholder:text-gray-400 font-semibold focus:outline-none focus:border-[#ff6600]"
              />
              <datalist id="pos-cart-customers-list">
                <option value="လက်လီဝယ်ယူသူ (General Retail Customer)" />
                {customers.map((c) => (
                  <option key={c.id} value={c.name}>
                    {c.phone ? `${c.name} (${c.phone})` : c.name}
                  </option>
                ))}
              </datalist>
            </div>

            {/* Existing Dropdown Selector */}
            <select
              id="select-cart-customer-dropdown"
              value={selectedCustomerId}
              onChange={(e) => {
                const val = e.target.value;
                setSelectedCustomerId(val);
                if (val) {
                  const matched = customers.find((c) => c.id === val);
                  if (matched) setCustomCustomerName(matched.name);
                } else {
                  setCustomCustomerName('');
                }
              }}
              className="w-full bg-white border border-gray-200 rounded-lg px-2 py-1 text-[11px] text-gray-700 focus:outline-none focus:border-[#ff6600]"
            >
              <option value="">-- စာရင်းထဲမှ အမြန်ရွေးမည် (သို့) လက်လီ --</option>
              <option value="">လက်လီဝယ်ယူသူ (General Retail Customer)</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} {c.creditBalance > 0 ? `(ကြွေးကျန်: ${c.creditBalance.toLocaleString()} Ks)` : ''}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Cart Item List */}
        <div className="flex-1 overflow-y-auto p-2.5 space-y-2">
          {cart.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-gray-400 space-y-3 py-12">
              <div className="w-16 h-16 rounded-full bg-gray-100 flex items-center justify-center text-gray-300">
                <ShoppingCart className="w-8 h-8" />
              </div>
              <div className="text-center">
                <p className="text-sm font-bold text-gray-700">ဘောက်ချာတွင် ပစ္စည်း မရှိသေးပါ</p>
                <p className="text-xs text-gray-400 mt-1">ဘယ်ဘက်ရှိ ပစ္စည်းများကို နှိပ်ပြီး ထည့်ပါ</p>
              </div>
              <button
                onClick={() => setMobileTab('catalog')}
                className="bg-[#ff6600] text-white text-xs font-bold px-4 py-2 rounded-xl shadow-xs hover:bg-[#e65c00] cursor-pointer flex items-center space-x-1.5"
              >
                <Plus className="w-4 h-4" />
                <span>ပစ္စည်းများ ရွေးချယ်ရန်</span>
              </button>
            </div>
          ) : (
            cart.map((item, idx) => (
              <div
                key={`${item.product.id}-${item.selectedPriceType}`}
                className="bg-gray-50 border border-gray-200 rounded-xl p-2.5 text-xs space-y-2 shadow-2xs"
              >
                <div className="flex justify-between items-start">
                  <div className="flex items-center space-x-2">
                    <div className="w-9 h-9 rounded-lg bg-white border border-gray-200 overflow-hidden flex items-center justify-center shrink-0">
                      {item.product.imageUrl ? (
                        <img
                          src={item.product.imageUrl}
                          alt={item.product.name}
                          className="w-full h-full object-cover"
                          referrerPolicy="no-referrer"
                        />
                      ) : (
                        <Package className="w-4 h-4 text-gray-400" />
                      )}
                    </div>
                    <div>
                      <div className="font-bold text-gray-900 text-xs">{item.product.name}</div>
                      <div className="text-[10px] text-gray-500 font-mono">{item.product.barcode}</div>
                    </div>
                  </div>
                  <button
                    onClick={() => removeFromCart(idx)}
                    className="text-gray-400 hover:text-red-600 p-1 cursor-pointer"
                    title="ဖျက်မည်"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Price Type & Unit Price & Wholesale Quick Suggestion */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11px] bg-white p-1.5 rounded-lg border border-gray-200">
                    <div className="flex items-center space-x-1">
                      <span className="text-[10px] text-gray-500 font-medium">ဈေးနှုန်း:</span>
                      <select
                        value={item.selectedPriceType}
                        onChange={(e) => updatePriceType(idx, e.target.value as SaleType)}
                        className="bg-gray-50 border border-gray-300 rounded px-1.5 py-0.5 text-gray-800 text-[11px] font-semibold focus:outline-none"
                      >
                        <option value="လက်လီ">လက်လီ ({item.product.retailPrice.toLocaleString()})</option>
                        {item.product.wholesalePrice1 > 0 && (
                          <option value="လက်ကား (၅ ထည်)">လက်ကား ၅ထည် ({item.product.wholesalePrice1.toLocaleString()})</option>
                        )}
                        {item.product.wholesalePrice2 > 0 && (
                          <option value="လက်ကား (၁၀ ထည်)">လက်ကား ၁၀ထည် ({item.product.wholesalePrice2.toLocaleString()})</option>
                        )}
                        {(item.product.wholesalePrice3 || 0) > 0 && (
                          <option value="လက်ကား (၂၀ ထည်)">
                            လက်ကား ၂၀ထည် ({(item.product.wholesalePrice3 || 0).toLocaleString()})
                          </option>
                        )}
                      </select>
                    </div>
                    <span className="font-mono font-bold text-gray-900">
                      {item.unitPrice.toLocaleString()} Ks
                    </span>
                  </div>

                  {/* Smart Wholesale Suggestion Chip if Qty matches wholesale thresholds and manual price is set */}
                  {item.qty >= 20 && (item.product.wholesalePrice3 || 0) > 0 && item.selectedPriceType !== 'လက်ကား (၂၀ ထည်)' && (
                    <button
                      type="button"
                      onClick={() => updatePriceType(idx, 'လက်ကား (၂၀ ထည်)')}
                      className="w-full text-[10px] bg-emerald-100 hover:bg-emerald-200 text-emerald-900 font-bold py-1 px-2 rounded-md flex items-center justify-between cursor-pointer transition-colors"
                    >
                      <span>💡 ၂၀ ထည် ပြည့်ပါပြီ - "လက်ကား ၂၀ထည်" ဈေး သို့ ပြောင်းမည်</span>
                      <span className="underline">ပြောင်းရန် နှိပ်ပါ</span>
                    </button>
                  )}

                  {item.qty >= 10 && item.qty < 20 && item.product.wholesalePrice2 > 0 && item.selectedPriceType !== 'လက်ကား (၁၀ ထည်)' && item.selectedPriceType !== 'လက်ကား (၂၀ ထည်)' && (
                    <button
                      type="button"
                      onClick={() => updatePriceType(idx, 'လက်ကား (၁၀ ထည်)')}
                      className="w-full text-[10px] bg-purple-100 hover:bg-purple-200 text-purple-900 font-bold py-1 px-2 rounded-md flex items-center justify-between cursor-pointer transition-colors"
                    >
                      <span>💡 ၁၀ ထည် ပြည့်ပါပြီ - "လက်ကား ၁၀ထည်" ဈေး သို့ ပြောင်းမည်</span>
                      <span className="underline">ပြောင်းရန် နှိပ်ပါ</span>
                    </button>
                  )}

                  {item.qty >= 5 && item.qty < 10 && item.product.wholesalePrice1 > 0 && item.selectedPriceType === 'လက်လီ' && (
                    <button
                      type="button"
                      onClick={() => updatePriceType(idx, 'လက်ကား (၅ ထည်)')}
                      className="w-full text-[10px] bg-blue-100 hover:bg-blue-200 text-blue-900 font-bold py-1 px-2 rounded-md flex items-center justify-between cursor-pointer transition-colors"
                    >
                      <span>💡 ၅ ထည် ပြည့်ပါပြီ - "လက်ကား ၅ထည်" ဈေး သို့ ပြောင်းမည်</span>
                      <span className="underline">ပြောင်းရန် နှိပ်ပါ</span>
                    </button>
                  )}
                </div>

                {/* Qty & Steppers & Discount & Subtotal */}
                <div className="flex items-center justify-between pt-1 border-t border-gray-200">
                  {/* Qty Controls with +5, +10, +20 quick buttons */}
                  <div className="flex items-center space-x-1">
                    <div className="flex items-center bg-white border border-gray-300 rounded-lg p-0.5 shadow-2xs">
                      <button
                        onClick={() => updateCartQty(idx, item.qty - 1)}
                        className="w-6 h-6 flex items-center justify-center text-gray-700 hover:bg-gray-100 rounded cursor-pointer font-bold"
                        title="၁ ခု လျှော့မည်"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <input
                        type="number"
                        min="1"
                        value={item.qty === 0 ? '' : item.qty}
                        onChange={(e) => {
                          const cleaned = e.target.value.replace(/^0+(?=\d)/, '');
                          updateCartQty(idx, parseFloat(cleaned) || 0);
                        }}
                        onBlur={() => {
                          if (!item.qty || item.qty < 1) updateCartQty(idx, 1);
                        }}
                        className="w-10 text-center font-mono font-bold text-xs bg-transparent focus:outline-none"
                        title="အရေအတွက် စိတ်ကြိုက်ပြင်ရေးရန်"
                      />
                      <button
                        onClick={() => updateCartQty(idx, item.qty + 1)}
                        className="w-6 h-6 flex items-center justify-center text-gray-700 hover:bg-gray-100 rounded cursor-pointer font-bold"
                        title="၁ ခု တိုးမည်"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>

                    {/* Wholesale Stepper Buttons */}
                    <button
                      type="button"
                      onClick={() => updateCartQty(idx, item.qty + 5)}
                      className="px-1.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold text-[10px] rounded border border-blue-200 cursor-pointer"
                      title="၅ ထည် ပေါင်းထည့်မည်"
                    >
                      +5
                    </button>
                    <button
                      type="button"
                      onClick={() => updateCartQty(idx, item.qty + 10)}
                      className="px-1.5 py-1 bg-purple-50 hover:bg-purple-100 text-purple-700 font-bold text-[10px] rounded border border-purple-200 cursor-pointer"
                      title="၁၀ ထည် ပေါင်းထည့်မည်"
                    >
                      +10
                    </button>
                    <button
                      type="button"
                      onClick={() => updateCartQty(idx, item.qty + 20)}
                      className="px-1.5 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-bold text-[10px] rounded border border-emerald-200 cursor-pointer"
                      title="၂၀ ထည် ပေါင်းထည့်မည်"
                    >
                      +20
                    </button>
                  </div>

                  {/* Discount Input */}
                  <div className="flex items-center space-x-1 text-[11px]">
                    <span className="text-[10px] text-gray-400">လျှော့:</span>
                    <input
                      type="number"
                      placeholder="0"
                      value={item.discount || ''}
                      onChange={(e) => updateDiscount(idx, parseFloat(e.target.value) || 0)}
                      className="w-12 bg-white border border-gray-300 rounded px-1 py-0.5 text-right font-mono text-[11px] focus:outline-none"
                    />
                  </div>

                  {/* Item Total */}
                  <div className="text-right">
                    <div className="font-bold text-xs md:text-sm text-[#ff6600] font-mono">
                      {item.total.toLocaleString()} Ks
                    </div>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {/* PRIMARY CHECKOUT & SELL SECTION (UNMISSABLE BUTTONS) */}
        <div className="p-3 bg-gray-100 border-t border-gray-300 space-y-2.5 shrink-0 shadow-inner">
          <div className="flex justify-between text-xs text-gray-600">
            <span>စုစုပေါင်း အရေအတွက်:</span>
            <span className="font-mono font-bold text-gray-900">{totalCartQty.toFixed(0)} ခု</span>
          </div>

          {totalCartDiscount > 0 && (
            <div className="flex justify-between text-xs text-amber-700 font-semibold">
              <span>စုစုပေါင်း လျှော့ငွေ:</span>
              <span className="font-mono font-bold">-{totalCartDiscount.toLocaleString()} Ks</span>
            </div>
          )}

          <div className="flex justify-between items-center text-sm font-bold text-gray-900 pt-1 border-t border-gray-300">
            <span>ကျသင့်ငွေ စုစုပေါင်း:</span>
            <span className="text-xl md:text-2xl font-mono font-black text-[#ff6600]">
              {totalCartAmount.toLocaleString()} Ks
            </span>
          </div>

          {/* MAIN PROMINENT SELL BUTTON (အရောင်းတင်မည် ခလုတ်ကြီး) */}
          <button
            id="btn-main-submit-sale"
            disabled={cart.length === 0}
            onClick={() => handleOpenPayment('Cash')}
            className={`w-full py-3.5 px-4 rounded-xl text-white font-black text-sm md:text-base flex items-center justify-center space-x-2 shadow-lg transition-all active:scale-98 cursor-pointer ${
              cart.length > 0
                ? 'bg-emerald-600 hover:bg-emerald-700 ring-2 ring-emerald-400/50'
                : 'bg-gray-400 cursor-not-allowed opacity-60'
            }`}
          >
            <CheckCircle2 className="w-5 h-5" />
            <span>အရောင်းတင်မည် (ငွေရှင်းရန် F9)</span>
          </button>

          {/* Secondary Quick Payment Options */}
          <div className="grid grid-cols-3 gap-1.5">
            <button
              id="btn-quick-cash"
              disabled={cart.length === 0}
              onClick={handleDirectQuickCashSale}
              className="bg-[#ff6600] hover:bg-[#e65c00] active:scale-95 disabled:opacity-40 text-white text-[11px] font-bold py-2 rounded-lg shadow-xs flex flex-col items-center justify-center cursor-pointer transition-all"
              title="ငွေအပြည့်ရရှိပြီး ၁ ချက်နှိပ် အရောင်းတင်မည်"
            >
              <Zap className="w-3.5 h-3.5 mb-0.5" />
              <span>ငွေသားအမြန်</span>
            </button>

            <button
              id="btn-pay-bank"
              disabled={cart.length === 0}
              onClick={() => handleOpenPayment('Bank')}
              className="bg-blue-600 hover:bg-blue-700 active:scale-95 disabled:opacity-40 text-white text-[11px] font-bold py-2 rounded-lg shadow-xs flex flex-col items-center justify-center cursor-pointer transition-all"
            >
              <CreditCard className="w-3.5 h-3.5 mb-0.5" />
              <span>KPay / Bank</span>
            </button>

            <button
              id="btn-pay-credit"
              disabled={cart.length === 0}
              onClick={() => handleOpenPayment('Credit')}
              className="bg-purple-600 hover:bg-purple-700 active:scale-95 disabled:opacity-40 text-white text-[11px] font-bold py-2 rounded-lg shadow-xs flex flex-col items-center justify-center cursor-pointer transition-all"
            >
              <Clock className="w-3.5 h-3.5 mb-0.5" />
              <span>အကြွေးရောင်း</span>
            </button>
          </div>
        </div>
      </div>

      {/* Far-Right Area: AI Assistant Chat Panel */}
      <div
        className={`h-full shrink-0 ${
          mobileTab === 'ai' ? 'flex w-full md:w-96 lg:w-auto' : 'hidden'
        } ${desktopRightTab === 'ai' ? 'md:flex md:w-96 lg:w-auto' : 'md:hidden'} ${
          aiPanelOpen ? 'lg:flex' : 'lg:hidden'
        }`}
      >
        <PosAiAssistantPanel
          products={products}
          cart={cart}
          sales={sales}
          selectedStore={selectedStore}
          activeStaffName={activeStaff?.name || 'Admin'}
          shopName={settings.shopName}
          onApplyCartActions={handleApplyAiCartActions}
          onConfirmAction={handleConfirmAiAction}
          onClose={() => {
            setMobileTab('catalog');
            setDesktopRightTab('cart');
            setAiPanelOpen(false);
          }}
        />
      </div>

      {/* Collapsed AI Assistant Rail on Desktop (lg+) */}
      {!aiPanelOpen && (
        <div className="hidden lg:flex flex-col items-center py-3 px-1.5 bg-white border-l border-gray-200 shrink-0">
          <button
            type="button"
            id="btn-open-ai-panel"
            onClick={() => setAiPanelOpen(true)}
            className="flex flex-col items-center space-y-2 p-2 rounded-xl bg-orange-50 hover:bg-orange-100 text-[#ff6600] border border-orange-200 cursor-pointer transition-colors"
            title="AI Assistant ဖွင့်မည်"
          >
            <PanelRightOpen className="w-4 h-4" />
            <Bot className="w-4 h-4" />
            <span className="text-[10px] font-bold [writing-mode:vertical-rl] tracking-wide">
              AI Assistant
            </span>
          </button>
        </div>
      )}

      {/* Camera Barcode Scanner Simulator Modal */}
      {cameraScannerOpen && (
        <div className="fixed inset-0 bg-black/80 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl p-4 max-w-sm w-full shadow-2xl text-center space-y-3">
            <h3 className="font-bold text-sm text-gray-900 flex items-center justify-center gap-1.5">
              <Camera className="w-4 h-4 text-[#ff6600]" />
              <span>Mobile Camera Barcode Scan</span>
            </h3>

            <div className="relative bg-black rounded-xl aspect-4/3 flex items-center justify-center overflow-hidden border-2 border-dashed border-[#ff6600]">
              <div className="absolute inset-x-4 top-1/2 -translate-y-1/2 h-0.5 bg-red-500 animate-pulse shadow-md"></div>
              <p className="text-white text-xs px-4">ပစ္စည်း Barcode ကို ကင်မရာရှေ့တွင် ချိန်ပါ...</p>
            </div>

            <div className="space-y-1 text-xs text-left">
              <p className="text-gray-500 text-[11px]">နမူနာ Barcode ရွေးချယ်ပြီး အမြန် Scan ဖတ်ပါ:</p>
              <div className="grid grid-cols-2 gap-1.5">
                {products.slice(0, 6).map((p) => (
                  <button
                    key={p.id}
                    onClick={() => {
                      handleAddToCart(p, 'လက်လီ');
                      setCameraScannerOpen(false);
                    }}
                    className="p-2 border rounded-lg text-[11px] font-semibold text-gray-800 hover:bg-orange-50 hover:border-[#ff6600] truncate text-left cursor-pointer"
                  >
                    <div className="font-mono text-[10px] text-gray-500">{p.barcode}</div>
                    <div className="truncate font-bold">{p.name}</div>
                  </button>
                ))}
              </div>
            </div>

            <button
              onClick={() => setCameraScannerOpen(false)}
              className="w-full py-2.5 bg-gray-200 hover:bg-gray-300 rounded-xl text-xs font-semibold text-gray-800 cursor-pointer"
            >
              ပိတ်မည် (Close Scanner)
            </button>
          </div>
        </div>
      )}

      {/* Payment Confirmation Modal (အရောင်းတင်ခြင်း အတည်ပြုရန်) */}
      {paymentModalOpen && (
        <div className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-white rounded-2xl p-5 max-w-md w-full shadow-2xl border border-gray-200 zoom-in-95 max-h-[95vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b pb-3 mb-3">
              <h3 className="text-base font-bold text-gray-900 flex items-center space-x-2">
                <Receipt className="w-5 h-5 text-[#ff6600]" />
                <span>အရောင်းတင်ခြင်း (ငွေပေးချေမှု အတည်ပြုရန်)</span>
              </h3>
            </div>

            {/* Payment Method Selector Tabs */}
            <div className="grid grid-cols-3 gap-1.5 p-1 bg-gray-100 rounded-xl mb-3 text-xs font-bold">
              <button
                type="button"
                onClick={() => setPaymentMethod('Cash')}
                className={`py-2 rounded-lg flex items-center justify-center space-x-1 cursor-pointer transition-all ${
                  paymentMethod === 'Cash'
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'text-gray-600 hover:bg-white/60'
                }`}
              >
                <Banknote className="w-3.5 h-3.5" />
                <span>ငွေသား (Cash)</span>
              </button>

              <button
                type="button"
                onClick={() => setPaymentMethod('Bank')}
                className={`py-2 rounded-lg flex items-center justify-center space-x-1 cursor-pointer transition-all ${
                  paymentMethod === 'Bank'
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'text-gray-600 hover:bg-white/60'
                }`}
              >
                <CreditCard className="w-3.5 h-3.5" />
                <span>KPay / Bank</span>
              </button>

              <button
                type="button"
                onClick={() => setPaymentMethod('Credit')}
                className={`py-2 rounded-lg flex items-center justify-center space-x-1 cursor-pointer transition-all ${
                  paymentMethod === 'Credit'
                    ? 'bg-purple-600 text-white shadow-xs'
                    : 'text-gray-600 hover:bg-white/60'
                }`}
              >
                <Clock className="w-3.5 h-3.5" />
                <span>အကြွေးရောင်း</span>
              </button>
            </div>

            <div className="space-y-3 text-xs mb-4">
              {/* Total Payable Box */}
              <div className="flex justify-between py-3 bg-orange-50 border border-orange-200 px-4 rounded-xl items-center">
                <div>
                  <span className="text-gray-600 font-semibold block text-[11px]">ကျသင့်ငွေ စုစုပေါင်း ({totalCartQty} ခု):</span>
                  <span className="text-[10px] text-gray-500 font-mono">{cart.length} မျိုး</span>
                </div>
                <span className="font-black text-xl md:text-2xl font-mono text-[#ff6600]">
                  {totalCartAmount.toLocaleString()} Ks
                </span>
              </div>

              {/* Items in Slip (Editable) */}
              <div className="space-y-1.5 bg-gray-50/80 p-2.5 rounded-xl border border-gray-200">
                <div className="flex items-center justify-between text-xs font-bold text-gray-800">
                  <span className="flex items-center gap-1.5">
                    <Package className="w-3.5 h-3.5 text-[#ff6600]" />
                    <span>စလစ်တွင်ပါသော ပစ္စည်းများ ({cart.length} မျိုး):</span>
                  </span>
                  <span className="font-mono text-gray-600 text-[11px]">{totalCartQty} ခု</span>
                </div>

                <div className="max-h-40 overflow-y-auto space-y-1.5 pr-1">
                  {cart.map((item, idx) => (
                    <div
                      key={`${item.product.id}-${item.selectedPriceType}-${idx}`}
                      className="bg-white p-2 rounded-lg border border-gray-200 text-xs space-y-1.5 shadow-2xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <div className="font-bold text-gray-900 truncate">{item.product.name}</div>
                          <div className="text-[10px] text-gray-500 flex items-center gap-1.5 flex-wrap">
                            <span className="font-mono">{item.unitPrice.toLocaleString()} Ks</span>
                            <span>•</span>
                            <span className="text-emerald-700 font-medium">လက်ကျန်: {item.product.stockQty}</span>
                          </div>
                        </div>

                        {/* Qty Stepper */}
                        <div className="flex items-center space-x-1 bg-gray-50 border border-gray-200 rounded-md p-0.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => updateCartQty(idx, item.qty - 1)}
                            className="w-5 h-5 flex items-center justify-center text-gray-600 hover:bg-gray-200 rounded font-bold cursor-pointer"
                          >
                            -
                          </button>
                          <span className="w-6 text-center font-mono font-bold text-xs">{item.qty}</span>
                          <button
                            type="button"
                            onClick={() => updateCartQty(idx, item.qty + 1)}
                            className="w-5 h-5 flex items-center justify-center text-gray-600 hover:bg-gray-200 rounded font-bold cursor-pointer"
                          >
                            +
                          </button>
                        </div>

                        {/* Line Total */}
                        <div className="text-right shrink-0 min-w-[70px]">
                          <div className="font-mono font-bold text-[#ff6600] text-xs">
                            {item.total.toLocaleString()} Ks
                          </div>
                        </div>

                        {/* Delete Button */}
                        <button
                          type="button"
                          onClick={() => removeFromCart(idx)}
                          className="text-gray-400 hover:text-red-500 p-1 cursor-pointer"
                          title="ဖျက်ရန်"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      {/* Price Type & Discount selectors in slip */}
                      <div className="flex items-center justify-between gap-2 pt-1 border-t border-gray-100 text-[10px]">
                        <select
                          value={item.selectedPriceType}
                          onChange={(e) => updatePriceType(idx, e.target.value as SaleType)}
                          className="bg-gray-50 border border-gray-200 rounded px-1.5 py-0.5 text-[10px] text-gray-700 focus:outline-none"
                        >
                          <option value="လက်လီ">လက်လီ ({item.product.retailPrice.toLocaleString()} Ks)</option>
                          {item.product.wholesalePrice1 > 0 && (
                            <option value="လက်ကား (၅ ထည်)">လက်ကား ၅ ({item.product.wholesalePrice1.toLocaleString()} Ks)</option>
                          )}
                          {item.product.wholesalePrice2 > 0 && (
                            <option value="လက်ကား (၁၀ ထည်)">လက်ကား ၁၀ ({item.product.wholesalePrice2.toLocaleString()} Ks)</option>
                          )}
                          {(item.product.wholesalePrice3 || 0) > 0 && (
                            <option value="လက်ကား (၂၀ ထည်)">လက်ကား ၂၀ ({(item.product.wholesalePrice3 || 0).toLocaleString()} Ks)</option>
                          )}
                        </select>

                        <div className="flex items-center space-x-1">
                          <span className="text-gray-500">လျှော့ငွေ:</span>
                          <input
                            type="number"
                            value={item.discount || ''}
                            onChange={(e) => updateDiscount(idx, parseFloat(e.target.value) || 0)}
                            placeholder="0"
                            className="w-16 bg-gray-50 border border-gray-200 rounded px-1 py-0.5 text-right font-mono text-[10px] focus:outline-none focus:border-[#ff6600]"
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Customer Selector inside Modal */}
              <div className="space-y-2 bg-gray-50/80 p-3 rounded-xl border border-gray-200">
                <div className="flex items-center justify-between">
                  <label className="font-bold text-gray-800 text-xs flex items-center gap-1.5">
                    <User className="w-3.5 h-3.5 text-[#ff6600]" />
                    <span>ဝယ်ယူသူဖောက်သည် (Customer):</span>
                  </label>
                  {selectedCustomerId ? (
                    <span className="text-[10px] font-bold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-full border border-emerald-200">
                      ✓ စာရင်းသွင်းပြီး
                    </span>
                  ) : customCustomerName.trim() ? (
                    <span className="text-[10px] font-bold text-blue-700 bg-blue-100 px-2 py-0.5 rounded-full border border-blue-200">
                      ✏️ စိတ်ကြိုက်အမည်
                    </span>
                  ) : (
                    <span className="text-[10px] text-gray-600 bg-gray-200 px-2 py-0.5 rounded-full">
                      လက်လီဖောက်သည်
                    </span>
                  )}
                </div>

                {/* 1. Direct Text input for custom name & quick search */}
                <div>
                  <div className="text-[10px] text-gray-500 font-medium mb-1">
                    ဖောက်သည်အမည် စိတ်ကြိုက်ရိုက်ထည့်ရန် (သို့) ရှာရန်:
                  </div>
                  <input
                    id="input-modal-customer-name"
                    type="text"
                    list="modal-customer-datalist"
                    placeholder="ဥပမာ- မစုစု၊ ကိုကျော်သူ (သို့) အမည် ရိုက်ထည့်ပါ..."
                    value={customCustomerName}
                    onChange={(e) => {
                      const val = e.target.value;
                      setCustomCustomerName(val);
                      const matched = customers.find(
                        (c) => c.name.trim().toLowerCase() === val.trim().toLowerCase()
                      );
                      if (matched) {
                        setSelectedCustomerId(matched.id);
                      } else {
                        setSelectedCustomerId('');
                      }
                    }}
                    className="w-full bg-white border border-gray-300 rounded-xl px-3 py-2 text-xs text-gray-900 font-bold placeholder:font-normal placeholder:text-gray-400 focus:outline-none focus:border-[#ff6600] shadow-2xs"
                  />
                  <datalist id="modal-customer-datalist">
                    <option value="လက်လီဝယ်ယူသူ (General Retail Customer)" />
                    {customers.map((c) => (
                      <option key={c.id} value={c.name}>
                        {c.phone ? `${c.name} (${c.phone})` : c.name}
                      </option>
                    ))}
                  </datalist>
                </div>

                {/* 2. Select from existing dropdown */}
                <div>
                  <div className="text-[10px] text-gray-500 font-medium mb-1">
                    သို့မဟုတ် ရှိပြီးသား ဖောက်သည်စာရင်းထဲမှ ရွေးမည်:
                  </div>
                  <select
                    id="select-modal-customer-dropdown"
                    value={selectedCustomerId}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSelectedCustomerId(val);
                      if (val) {
                        const matched = customers.find((c) => c.id === val);
                        if (matched) setCustomCustomerName(matched.name);
                      } else {
                        setCustomCustomerName('');
                      }
                    }}
                    className="w-full bg-white border border-gray-300 rounded-xl px-3 py-2 text-xs text-gray-800 focus:outline-none focus:border-[#ff6600]"
                  >
                    <option value="">-- စာရင်းထဲမှ ရွေးမည် (Select Customer) --</option>
                    <option value="">လက်လီဝယ်ယူသူ (General Retail Customer)</option>
                    {customers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} {c.creditBalance > 0 ? `(ကြွေးကျန်: ${c.creditBalance.toLocaleString()} Ks)` : ''}
                      </option>
                    ))}
                  </select>
                </div>

                {/* 3. Quick Tap Pills */}
                <div className="flex flex-wrap gap-1 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedCustomerId('');
                      setCustomCustomerName('');
                    }}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer border transition-colors ${
                      !selectedCustomerId && !customCustomerName
                        ? 'bg-gray-800 text-white border-gray-800'
                        : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-100'
                    }`}
                  >
                    လက်လီ (General)
                  </button>
                  {customers.map((c) => {
                    const isSelected = selectedCustomerId === c.id || (customCustomerName.trim() && customCustomerName.trim().toLowerCase() === c.name.trim().toLowerCase());
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => {
                          setSelectedCustomerId(c.id);
                          setCustomCustomerName(c.name);
                        }}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer border transition-colors truncate max-w-[150px] ${
                          isSelected
                            ? 'bg-[#ff6600] text-white border-[#ff6600] shadow-xs'
                            : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-100'
                        }`}
                        title={c.name}
                      >
                        {c.name}
                      </button>
                    );
                  })}
                </div>

                {/* Info / Balance / Save Prompt */}
                {(() => {
                  const currentCustomer = customers.find(
                    (c) => c.id === selectedCustomerId || (customCustomerName.trim() && c.name.trim().toLowerCase() === customCustomerName.trim().toLowerCase())
                  );
                  if (currentCustomer && currentCustomer.creditBalance > 0) {
                    return (
                      <div className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-2 flex justify-between items-center">
                        <span className="font-medium">ယခင် ကြွေးကျန်ငွေ:</span>
                        <span className="font-mono font-bold text-red-600">
                          {currentCustomer.creditBalance.toLocaleString()} Ks
                        </span>
                      </div>
                    );
                  }
                  if (!currentCustomer && customCustomerName.trim()) {
                    return (
                      <label className="flex items-center space-x-1.5 text-[11px] text-gray-700 cursor-pointer pt-1 bg-white p-2 rounded-lg border border-gray-200">
                        <input
                          type="checkbox"
                          checked={saveNewCustomerPrompt}
                          onChange={(e) => setSaveNewCustomerPrompt(e.target.checked)}
                          className="rounded text-[#ff6600] focus:ring-[#ff6600]"
                        />
                        <span>
                          <strong>"{customCustomerName.trim()}"</strong> ကို ဖောက်သည်စာရင်းထဲသို့ အမြဲတမ်း ထည့်သိမ်းမည်
                        </span>
                      </label>
                    );
                  }
                  return null;
                })()}
              </div>

              {paymentMethod === 'Cash' && (
                <div className="space-y-2.5 pt-1">
                  <div>
                    <label className="block font-semibold text-gray-700 mb-1">ပေးငွေ (Tendered Cash):</label>
                    <input
                      type="number"
                      value={cashTendered || ''}
                      onChange={(e) => setCashTendered(parseFloat(e.target.value) || 0)}
                      className="w-full bg-white border-2 border-emerald-500 rounded-xl p-2.5 text-lg font-mono font-bold focus:outline-none"
                    />
                  </div>

                  {/* Cash Quick Presets */}
                  <div className="flex flex-wrap gap-1.5">
                    {cashShortcuts.map((sc, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => setCashTendered(sc.value)}
                        className={`px-2.5 py-1 rounded-lg text-xs font-mono font-semibold cursor-pointer border ${
                          cashTendered === sc.value
                            ? 'bg-emerald-600 text-white border-emerald-600'
                            : 'bg-gray-50 hover:bg-gray-100 text-gray-700 border-gray-200'
                        }`}
                      >
                        {sc.label}
                      </button>
                    ))}
                  </div>

                  <div className="flex justify-between items-center text-xs p-2.5 bg-emerald-50 border border-emerald-200 rounded-xl">
                    <span className="text-emerald-900 font-semibold">ပြန်အမ်းငွေ (Change):</span>
                    <span className="font-mono font-black text-emerald-700 text-lg">
                      {Math.max(0, cashTendered - totalCartAmount).toLocaleString()} Ks
                    </span>
                  </div>
                </div>
              )}

              {paymentMethod === 'Bank' && (
                <div className="p-3 bg-blue-50 border border-blue-200 text-blue-900 rounded-xl space-y-1">
                  <div className="font-bold flex items-center space-x-1.5">
                    <CreditCard className="w-4 h-4 text-blue-600" />
                    <span>KPay / Wave / AYA / CB Pay စနစ်</span>
                  </div>
                  <div className="text-[11px] text-blue-700">
                    ဖောက်သည်မှ မိုဘိုင်းဘဏ်ဖြင့် ငွေလွှဲပြီးကြောင်း အတည်ပြုပြီး အရောင်းတင်ပါ။
                  </div>
                </div>
              )}

              {paymentMethod === 'Credit' && (
                <div className="p-3 bg-purple-50 border border-purple-200 text-purple-900 rounded-xl space-y-1">
                  <div className="font-bold flex items-center space-x-1.5">
                    <Clock className="w-4 h-4 text-purple-600" />
                    <span>အကြွေးအရောင်း (Credit Sale)</span>
                  </div>
                  <div className="text-[11px] text-purple-700">
                    {selectedCustomerId
                      ? `ဖောက်သည် "${customers.find((c) => c.id === selectedCustomerId)?.name}" ၏ အကြွေးစာရင်းသို့ ထည့်သွင်းသွားပါမည်။`
                      : '⚠️ သတိပေးချက်: ဖောက်သည် မရွေးချယ်ထားပါက အထွေထွေ အကြွေးစာရင်းသို့ မှတ်တမ်းတင်ပါမည်။'}
                  </div>
                </div>
              )}
            </div>

            {/* Modal Bottom Actions */}
            <div className="flex space-x-2 border-t pt-3.5">
              <button
                type="button"
                onClick={() => setPaymentModalOpen(false)}
                className="flex-1 py-3 text-xs font-semibold text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-xl cursor-pointer"
              >
                မလုပ်ဆောင်ပါ
              </button>
              <button
                type="button"
                id="btn-confirm-final-sale"
                onClick={handleConfirmModalSale}
                className="flex-2 py-3 text-xs md:text-sm font-black text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl shadow-lg cursor-pointer flex items-center justify-center space-x-2 transition-all active:scale-95"
              >
                <CheckCircle2 className="w-5 h-5" />
                <span>အရောင်းတင်မည် (သိမ်းမည်)</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Printable Receipt Modal */}
      {receiptModalOpen && lastCompletedSale && (
        <ReceiptModal
          sale={lastCompletedSale}
          onClose={() => setReceiptModalOpen(false)}
        />
      )}
    </div>
  );
};
