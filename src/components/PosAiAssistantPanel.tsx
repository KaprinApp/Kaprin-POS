import React, { useState, useRef, useEffect } from 'react';
import {
  Send,
  Bot,
  RotateCcw,
  PanelRightClose,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Loader2,
} from 'lucide-react';
import { Product, CartItem, SaleRecord, PaymentMethod } from '../types';

export interface PosCartAction {
  type: 'add_to_cart' | 'remove_from_cart';
  productId: string;
  productName: string;
  barcode: string;
  quantity: number;
  priceType?: string;
}

export interface PosPendingConfirmation {
  id: string;
  action: 'clear_cart' | 'complete_checkout';
  title: string;
  description: string;
  paymentMethod?: PaymentMethod;
  cashTenderedMMK?: number;
  totalAmountMMK: number;
  totalQty: number;
  itemCount: number;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: string;
  toolsCalled?: string[];
  confirmations?: PosPendingConfirmation[];
  isError?: boolean;
}

interface PosAiAssistantPanelProps {
  products: Product[];
  cart: CartItem[];
  sales: SaleRecord[];
  selectedStore: string;
  activeStaffName: string;
  shopName: string;
  onApplyCartActions: (actions: PosCartAction[]) => void;
  onConfirmAction: (confirmation: PosPendingConfirmation) => void;
  onClose?: () => void;
}

const TOOL_LABELS: Record<string, string> = {
  check_stock: 'Stock စစ်ဆေးခြင်း',
  add_to_cart: 'Cart ထဲထည့်ခြင်း',
  remove_from_cart: 'Cart မှဖယ်ခြင်း',
  get_sales_summary: 'အရောင်းစာရင်း',
  clear_cart: 'Cart ရှင်းရန်တောင်းဆိုမှု',
  complete_checkout: 'ငွေရှင်းရန်တောင်းဆိုမှု',
};

const QUICK_PROMPTS = [
  'ဒီနေ့ အရောင်းစာရင်း ပြပါ',
  'လက်ကျန်နည်းနေတဲ့ ပစ္စည်းတွေ စစ်မယ်',
  'ပစ္စည်းအားလုံး Stock လက်ကျန် စစ်ပေးပါ',
];

export const PosAiAssistantPanel: React.FC<PosAiAssistantPanelProps> = ({
  products,
  cart,
  sales,
  selectedStore,
  activeStaffName,
  shopName,
  onApplyCartActions,
  onConfirmAction,
  onClose,
}) => {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [confirmationStates, setConfirmationStates] = useState<
    Record<string, 'pending' | 'confirmed' | 'cancelled'>
  >({});

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isLoading]);

  const formatTimeNow = () =>
    new Date().toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });

  const getLocalTodayDate = () => {
    const today = new Date();
    return `${String(today.getMonth() + 1).padStart(2, '0')}/${String(
      today.getDate()
    ).padStart(2, '0')}/${today.getFullYear()}`;
  };

  const sendMessage = async (textToSend?: string) => {
    const trimmed = (textToSend ?? input).trim();
    if (!trimmed || isLoading) return;

    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      text: trimmed,
      timestamp: formatTimeNow(),
    };

    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    if (!textToSend) setInput('');
    setIsLoading(true);

    try {
      const response = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: nextHistory
            .filter((m) => !m.isError)
            .map((m) => ({
              role: m.role,
              text: m.text,
            })),
          posState: {
            products,
            cart,
            sales,
            todayDate: getLocalTodayDate(),
            selectedStore,
            activeStaffName,
            shopName,
          },
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data?.error || 'AI Assistant နှင့် ချိတ်ဆက်၍ မရပါ။');
      }

      if (Array.isArray(data.cartActions) && data.cartActions.length > 0) {
        onApplyCartActions(data.cartActions as PosCartAction[]);
      }

      const pendingList: PosPendingConfirmation[] = Array.isArray(data.pendingConfirmations)
        ? data.pendingConfirmations
        : [];

      if (pendingList.length > 0) {
        setConfirmationStates((prev) => {
          const updated = { ...prev };
          for (const conf of pendingList) {
            updated[conf.id] = 'pending';
          }
          return updated;
        });
      }

      const assistantMsg: ChatMessage = {
        id: `ai-${Date.now()}`,
        role: 'assistant',
        text: data.reply || 'ဆောင်ရွက်ပြီးပါပြီ။',
        timestamp: formatTimeNow(),
        toolsCalled: Array.isArray(data.toolsCalled) ? data.toolsCalled : [],
        confirmations: pendingList,
      };

      setMessages((prev) => [...prev, assistantMsg]);
    } catch (err: unknown) {
      const errorMessage =
        err instanceof Error
          ? err.message
          : 'AI Assistant တုံ့ပြန်မှု ရယူရာတွင် အမှားဖြစ်ပွားပါသည်။';

      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'assistant',
          text: errorMessage,
          timestamp: formatTimeNow(),
          isError: true,
        },
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleConfirm = (confirmation: PosPendingConfirmation) => {
    if (confirmationStates[confirmation.id] !== 'pending') return;
    setConfirmationStates((prev) => ({ ...prev, [confirmation.id]: 'confirmed' }));
    onConfirmAction(confirmation);
  };

  const handleCancelConfirmation = (confirmation: PosPendingConfirmation) => {
    if (confirmationStates[confirmation.id] !== 'pending') return;
    setConfirmationStates((prev) => ({ ...prev, [confirmation.id]: 'cancelled' }));
  };

  const handleClearChat = () => {
    setMessages([]);
    setConfirmationStates({});
    inputRef.current?.focus();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  return (
    <aside
      id="pos-ai-assistant-panel"
      aria-label="POS AI Assistant"
      className="w-full lg:w-[340px] xl:w-[370px] bg-white border-l border-gray-200 flex flex-col h-full shrink-0 select-text"
    >
      {/* Panel Header */}
      <div className="px-3.5 py-2.5 bg-gray-50 border-b border-gray-200 flex items-center justify-between shrink-0">
        <div className="flex items-center space-x-2 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-orange-100 text-[#ff6600] flex items-center justify-center shrink-0">
            <Bot className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h3 className="font-bold text-xs md:text-sm text-gray-900 truncate">
              POS AI Assistant
            </h3>
            <p className="text-[11px] text-gray-500 truncate">
              {products.length} မျိုး · Cart {cart.reduce((s, c) => s + c.qty, 0)} ခု
            </p>
          </div>
        </div>

        <div className="flex items-center space-x-1 shrink-0">
          <button
            type="button"
            onClick={handleClearChat}
            disabled={messages.length === 0 || isLoading}
            className="p-2 text-gray-500 hover:text-gray-900 hover:bg-gray-200/70 disabled:opacity-30 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
            title="စကားဝိုင်း ရှင်းလင်းမည်"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="p-2 text-gray-500 hover:text-gray-900 hover:bg-gray-200/70 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
              title="AI Panel ပိတ်မည်"
            >
              <PanelRightClose className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Chat Messages Viewport */}
      <div className="flex-1 overflow-y-auto p-3.5 space-y-3 bg-white">
        {messages.length === 0 ? (
          <div className="h-full flex flex-col justify-between py-2">
            <div className="space-y-3">
              <div className="p-3.5 bg-[#f8f9fa] border border-gray-200 rounded-xl space-y-2">
                <p className="text-xs font-bold text-gray-900">
                  မင်္ဂလာပါ! POS AI Assistant မှ ကူညီပေးနိုင်ပါတယ်
                </p>
                <p className="text-xs text-gray-600 leading-relaxed">
                  ပစ္စည်းလက်ကျန် စစ်ဆေးခြင်း၊ ခြင်းတောင်း (Cart) ထဲ ပစ္စည်းထည့်ခြင်း/ဖယ်ခြင်း နှင့် ဒီနေ့အရောင်းစာရင်းများကို စကားပြောရုံဖြင့် တိုက်ရိုက်လုပ်ဆောင်နိုင်ပါသည်။
                </p>
              </div>

              <div className="space-y-1.5">
                <p className="text-[11px] font-semibold text-gray-500 px-0.5">
                  အမြန်မေးမြန်းရန်
                </p>
                <div className="flex flex-col space-y-1.5">
                  {QUICK_PROMPTS.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => sendMessage(prompt)}
                      disabled={isLoading}
                      className="w-full text-left px-3 py-2.5 text-xs font-medium text-gray-800 bg-white hover:bg-orange-50/70 hover:border-[#ff6600]/50 border border-gray-200 rounded-xl transition-colors cursor-pointer"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="pt-3 border-t border-gray-100 text-[11px] text-gray-500 space-y-1">
              <p className="font-semibold text-gray-700">နမူနာ ခိုင်းစေပုံများ</p>
              <p>· "Shirt ၂ ထည် Cart ထဲထည့်ပေးပါ"</p>
              <p>· "Tshirt လက်ကျန် ဘယ်နှထည်ကျန်သေးလဲ"</p>
              <p>· "ဒီနေ့ အရောင်းစုစုပေါင်း ဘယ်လောက်ရှိပြီလဲ"</p>
            </div>
          </div>
        ) : (
          messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex flex-col ${
                msg.role === 'user' ? 'items-end' : 'items-start'
              } space-y-1.5`}
            >
              {/* Clean unboxed metadata row */}
              <div className="flex items-center gap-1.5 text-[11px] text-gray-400 px-0.5">
                <span className="font-semibold text-gray-600">
                  {msg.role === 'user' ? activeStaffName || 'Cashier' : 'AI Assistant'}
                </span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{msg.timestamp}</span>
                {msg.toolsCalled && msg.toolsCalled.length > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-gray-500">
                      {msg.toolsCalled.map((t) => TOOL_LABELS[t] || t).join(' · ')}
                    </span>
                  </>
                )}
              </div>

              {/* Message bubble */}
              {msg.isError ? (
                <div className="max-w-[95%] w-full p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs flex items-start space-x-2">
                  <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                  <span className="leading-relaxed whitespace-pre-wrap">{msg.text}</span>
                </div>
              ) : (
                <div
                  className={`max-w-[92%] px-3.5 py-2.5 rounded-xl text-xs leading-relaxed whitespace-pre-wrap tabular-nums ${
                    msg.role === 'user'
                      ? 'bg-gray-900 text-white'
                      : 'bg-[#f8f9fa] border border-gray-200 text-gray-900'
                  }`}
                >
                  {msg.text}
                </div>
              )}

              {/* Destructive Action Confirmation Cards */}
              {msg.confirmations &&
                msg.confirmations.map((conf) => {
                  const status = confirmationStates[conf.id] || 'pending';
                  return (
                    <div
                      key={conf.id}
                      className="w-full max-w-[95%] p-3 rounded-xl bg-amber-50/70 border border-amber-200 space-y-2.5"
                    >
                      <div className="space-y-1">
                        <div className="text-xs font-bold text-gray-900">
                          {conf.title}
                        </div>
                        <p className="text-xs text-gray-700 leading-relaxed tabular-nums">
                          {conf.description}
                        </p>
                      </div>

                      {status === 'pending' ? (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleConfirm(conf)}
                            className="flex-1 py-2 px-3 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-lg flex items-center justify-center space-x-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>အတည်ပြုမည်</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleCancelConfirmation(conf)}
                            className="flex-1 py-2 px-3 bg-white hover:bg-gray-100 text-gray-700 border border-gray-300 text-xs font-semibold rounded-lg flex items-center justify-center space-x-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            <span>မလုပ်ဆောင်ပါ</span>
                          </button>
                        </div>
                      ) : status === 'confirmed' ? (
                        <div className="text-xs font-semibold text-emerald-700 flex items-center space-x-1.5">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>အတည်ပြုပြီး ဆောင်ရွက်ပြီးပါပြီ</span>
                        </div>
                      ) : (
                        <div className="text-xs font-medium text-gray-500 flex items-center space-x-1.5">
                          <XCircle className="w-3.5 h-3.5" />
                          <span>ပယ်ဖျက်ပြီးပါပြီ</span>
                        </div>
                      )}
                    </div>
                  );
                })}
            </div>
          ))
        )}

        {isLoading && (
          <div className="flex items-start space-x-2 text-xs text-gray-500 py-1">
            <Loader2 className="w-4 h-4 animate-spin text-[#ff6600] shrink-0" />
            <span>POS စနစ်ဒေတာများကို စစ်ဆေးနေပါသည်...</span>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Quick Chips when chat already has messages */}
      {messages.length > 0 && (
        <div className="px-3 py-1.5 bg-gray-50/70 border-t border-gray-100 flex items-center gap-1.5 overflow-x-auto shrink-0">
          {QUICK_PROMPTS.map((prompt) => (
            <button
              key={prompt}
              type="button"
              onClick={() => sendMessage(prompt)}
              disabled={isLoading}
              className="px-2.5 py-1 text-[11px] font-medium text-gray-700 bg-white hover:bg-orange-50 border border-gray-200 rounded-md whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-40 transition-colors"
            >
              {prompt}
            </button>
          ))}
        </div>
      )}

      {/* Input Composer */}
      <div className="p-3 bg-gray-50 border-t border-gray-200 shrink-0">
        <div className="flex items-end space-x-2">
          <textarea
            ref={inputRef}
            id="pos-ai-chat-input"
            rows={2}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="မေးမြန်းရန် သို့မဟုတ် Cart ထဲထည့်ခိုင်းရန် ရိုက်ထည့်ပါ..."
            disabled={isLoading}
            className="flex-1 resize-none bg-white border border-gray-300 rounded-xl px-3 py-2 text-xs text-gray-900 placeholder:text-gray-400 focus:outline-none focus:border-[#ff6600] focus:ring-1 focus:ring-[#ff6600] disabled:bg-gray-100"
          />
          <button
            id="btn-pos-ai-send"
            type="button"
            onClick={() => sendMessage()}
            disabled={!input.trim() || isLoading}
            className="h-10 w-10 bg-[#ff6600] hover:bg-[#e65c00] disabled:bg-gray-300 text-white rounded-xl flex items-center justify-center transition-colors cursor-pointer disabled:cursor-not-allowed shrink-0"
            title="ပေးပို့မည်"
          >
            {isLoading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Send className="w-4 h-4" />
            )}
          </button>
        </div>
      </div>
    </aside>
  );
};
