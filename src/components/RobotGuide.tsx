import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Bot,
  X,
  Send,
  Loader2,
  Sparkles,
  RotateCcw,
  FileText,
  CheckCircle2,
  ArrowUpRight,
} from 'lucide-react';
import type { NavTabId } from './Navigation';

export interface RobotCollectedInfo {
  style: string | null;
  length: number | null;
  width: number | null;
  floors: number | null;
  location: string | null;
  address: string | null;
  buildingType: string | null;
}

interface ChatMessage {
  id: string;
  role: 'robot' | 'user';
  text: string;
  suggestedTab?: NavTabId | null;
}

interface RobotGuideProps {
  activeTabLabel: string;
  onNavigateTab: (tabId: NavTabId) => void;
  onComplete: (info: RobotCollectedInfo) => Promise<void> | void;
  isGenerating: boolean;
}

const QUICK_PROMPTS = [
  'Tư vấn báo giá nhà phố',
  'Chọn mẫu hợp đồng phù hợp',
  'Gợi ý phong cách thiết kế',
  'Xem quy trình thi công',
];

const TAB_LABELS: Record<NavTabId, string> = {
  home: 'Trang chủ',
  create: 'Lập hồ sơ AI',
  pricing: 'Đơn giá',
  reference: 'Tham khảo',
  process: 'Quy trình',
};

const INITIAL_INFO: RobotCollectedInfo = {
  style: null,
  length: null,
  width: null,
  floors: null,
  location: null,
  address: null,
  buildingType: null,
};

const GREETING_TEXT =
  'Xin chào anh/chị! Em là Trợ lý Phố Xanh AI (hỗ trợ 24/7). Anh/chị cần tư vấn báo giá, chọn mẫu hợp đồng, gợi ý phong cách thiết kế, hay muốn em tự điền hồ sơ từ kích thước đất & số tầng ạ?';

export const RobotGuide: React.FC<RobotGuideProps> = ({
  activeTabLabel,
  onNavigateTab,
  onComplete,
  isGenerating,
}) => {
  const [open, setOpen] = useState(false);
  const [showGreeting, setShowGreeting] = useState(true);
  const [input, setInput] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [info, setInfo] = useState<RobotCollectedInfo>(INITIAL_INFO);
  const [isReady, setIsReady] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    { id: 'greeting', role: 'robot', text: GREETING_TEXT },
  ]);

  const draggingRef = useRef(false);
  const scrollEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isSending, open]);

  // Tự động ẩn bong bóng chào sau 5 giây
  useEffect(() => {
    const timer = setTimeout(() => setShowGreeting(false), 5000);
    return () => clearTimeout(timer);
  }, []);

  const handleToggleOpen = () => {
    if (draggingRef.current) return;
    setOpen(prev => {
      const next = !prev;
      if (next) setShowGreeting(false);
      return next;
    });
  };

  const handleReset = () => {
    setInfo(INITIAL_INFO);
    setIsReady(false);
    setInput('');
    setMessages([{ id: `greeting-${Date.now()}`, role: 'robot', text: GREETING_TEXT }]);
  };

  const sendMessage = async (textOverride?: string) => {
    const text = (textOverride ?? input).trim();
    if (!text || isSending || isGenerating) return;

    const userMsg: ChatMessage = { id: `u-${Date.now()}`, role: 'user', text };
    const nextHistory = [...messages, userMsg].slice(-6);
    setMessages(prev => [...prev, userMsg]);
    if (!textOverride) setInput('');
    setIsSending(true);

    try {
      const response = await fetch('/api/gemini/robot-parse', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: text,
          current: info,
          activeTab: activeTabLabel,
          history: nextHistory.map(m => ({ role: m.role, text: m.text })),
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.message || 'Không thể xử lý yêu cầu.');
      }

      const nextInfo: RobotCollectedInfo = {
        style: data.style ?? info.style,
        length: data.length ?? info.length,
        width: data.width ?? info.width,
        floors: data.floors ?? info.floors,
        location: data.location ?? info.location,
        address: data.address ?? info.address,
        buildingType: data.buildingType ?? info.buildingType,
      };

      const computedReady =
        Boolean(data.ready) ||
        Boolean(
          nextInfo.length &&
            nextInfo.width &&
            nextInfo.floors &&
            (nextInfo.address || nextInfo.location)
        );

      setInfo(nextInfo);
      setIsReady(computedReady);

      setMessages(prev => [
        ...prev,
        {
          id: `r-${Date.now()}`,
          role: 'robot',
          text:
            data.reply ||
            'Em đã ghi nhận thông tin ạ. Anh/chị chia sẻ thêm để em tư vấn sát hơn nhé!',
          suggestedTab: data.suggestedTab || null,
        },
      ]);
    } catch (err: any) {
      setMessages(prev => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'robot',
          text: err?.message || 'Xin lỗi anh/chị, hệ thống đang bận. Vui lòng thử lại sau giây lát ạ.',
        },
      ]);
    } finally {
      setIsSending(false);
    }
  };

  const handleConfirmGenerate = async () => {
    if (!isReady || isGenerating) return;
    const finalInfo: RobotCollectedInfo = {
      ...info,
      style: info.style || 'Hiện đại Minimalist',
      buildingType: info.buildingType || 'Nhà phố',
      location: info.location || 'TP. Hồ Chí Minh',
    };
    setMessages(prev => [
      ...prev,
      {
        id: `gen-${Date.now()}`,
        role: 'robot',
        text: 'Em đã điền thông tin vào hồ sơ và đang tự động lập Báo giá trọn gói kèm Hợp đồng xây dựng cho anh/chị...',
      },
    ]);
    await onComplete(finalInfo);
    setMessages(prev => [
      ...prev,
      {
        id: `done-${Date.now()}`,
        role: 'robot',
        text: 'Hoàn tất ạ! Anh/chị chuyển giữa 2 tab Báo giá và Hợp đồng trên màn hình để xem, rà soát pháp lý 2026 và lưu PDF A4.',
      },
    ]);
    setOpen(false);
  };

  const area = info.length && info.width ? Math.round(info.length * info.width) : null;
  const hasAnyCollected = Boolean(info.style || area || info.floors || info.address || info.location);

  return (
    <div className="fixed bottom-20 right-4 md:bottom-6 md:right-6 z-40 no-print flex flex-col items-end gap-3 pointer-events-none">
      {/* Khung chat kèm gợi ý câu hỏi nhanh */}
      <AnimatePresence>
        {open && (
          <motion.div
            key="robot-panel"
            initial={{ opacity: 0, y: 16, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 14, scale: 0.95 }}
            transition={{ duration: 0.2 }}
            className="pointer-events-auto w-[calc(100vw-2rem)] max-w-sm rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[72vh]"
          >
            {/* Header */}
            <div className="bg-slate-900 text-white px-4 py-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-full bg-sky-600 flex items-center justify-center shrink-0">
                  <Bot className="w-5 h-5" />
                </div>
                <div className="leading-tight min-w-0">
                  <div className="text-sm font-semibold truncate">Trợ lý Phố Xanh AI</div>
                  <div className="text-[11px] text-slate-300 truncate">
                    Đang ở mục: {activeTabLabel} • Hỗ trợ 24/7
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={handleReset}
                  className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors"
                  title="Bắt đầu lại"
                  aria-label="Bắt đầu lại cuộc trò chuyện"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors"
                  title="Đóng"
                  aria-label="Đóng khung chat"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Gợi ý hỏi nhanh */}
            <div className="p-3 bg-slate-50 border-b border-slate-200">
              <div className="text-[11px] font-medium text-slate-500 mb-2 flex items-center gap-1">
                <Sparkles className="w-3.5 h-3.5 text-sky-600" />
                Gợi ý hỏi nhanh
              </div>
              <div className="flex flex-wrap gap-1.5">
                {QUICK_PROMPTS.map(prompt => (
                  <button
                    key={prompt}
                    type="button"
                    disabled={isSending || isGenerating}
                    onClick={() => sendMessage(prompt)}
                    className="text-xs px-2.5 py-1.5 rounded-full bg-white border border-slate-200 text-slate-700 hover:border-sky-500 hover:text-sky-700 transition-colors disabled:opacity-50"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>

            {/* Thông số đã thu thập (chỉ hiện khi khách bắt đầu cung cấp) */}
            {hasAnyCollected && (
              <div className="px-3 py-2 bg-sky-50/60 border-b border-sky-100 flex flex-wrap gap-1.5 text-[10px] font-bold">
                {info.style && (
                  <span className="px-2 py-0.5 rounded-lg bg-white text-sky-700 border border-sky-200">
                    Kiểu: {info.style}
                  </span>
                )}
                {area && (
                  <span className="px-2 py-0.5 rounded-lg bg-white text-sky-700 border border-sky-200">
                    {info.length}×{info.width}m ({area}m²)
                  </span>
                )}
                {info.floors && (
                  <span className="px-2 py-0.5 rounded-lg bg-white text-sky-700 border border-sky-200">
                    {info.floors} tầng
                  </span>
                )}
                {(info.address || info.location) && (
                  <span className="px-2 py-0.5 rounded-lg bg-white text-sky-700 border border-sky-200 max-w-full truncate">
                    {info.address || info.location}
                  </span>
                )}
              </div>
            )}

            {/* Danh sách tin nhắn */}
            <div className="flex-1 overflow-y-auto p-3.5 space-y-2.5 bg-white min-h-[170px]">
              {messages.map(m => (
                <div key={m.id} className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}>
                  <div
                    className={`max-w-[88%] px-3.5 py-2.5 rounded-2xl text-xs leading-relaxed whitespace-pre-line shadow-sm ${
                      m.role === 'user'
                        ? 'bg-sky-600 text-white rounded-br-md'
                        : 'bg-slate-50 text-slate-700 border border-slate-200 rounded-bl-md'
                    }`}
                  >
                    {m.text}
                  </div>
                  {m.role === 'robot' && m.suggestedTab && (
                    <button
                      type="button"
                      onClick={() => {
                        onNavigateTab(m.suggestedTab!);
                        setOpen(false);
                      }}
                      className="mt-1.5 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-50 hover:bg-sky-100 border border-sky-200 text-sky-700 text-[11px] font-semibold transition-colors"
                    >
                      Mở tab {TAB_LABELS[m.suggestedTab]}
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))}
              {isSending && (
                <div className="flex justify-start">
                  <div className="px-3.5 py-2.5 rounded-2xl rounded-bl-md bg-slate-50 border border-slate-200 text-xs text-slate-500 flex items-center gap-2">
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-sky-600" />
                    Đang trả lời...
                  </div>
                </div>
              )}
              <div ref={scrollEndRef} />
            </div>

            {/* Nút lập Báo giá + Hợp đồng khi đủ thông số */}
            {isReady && (
              <div className="px-3 py-2.5 bg-emerald-50 border-t border-emerald-200">
                <button
                  type="button"
                  onClick={handleConfirmGenerate}
                  disabled={isGenerating}
                  className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-2 shadow-sm transition-colors disabled:opacity-60"
                >
                  {isGenerating ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Đang lập Báo giá & Hợp đồng...
                    </>
                  ) : (
                    <>
                      <FileText className="w-4 h-4" />
                      Tự điền & Lập Báo giá + Hợp đồng
                    </>
                  )}
                </button>
                <p className="text-[10px] text-emerald-700 mt-1 flex items-center justify-center gap-1 font-medium">
                  <CheckCircle2 className="w-3 h-3" /> Chuẩn pháp lý xây dựng 2026
                </p>
              </div>
            )}

            {/* Ô nhập tin nhắn */}
            <form
              onSubmit={e => {
                e.preventDefault();
                sendMessage();
              }}
              className="p-3 bg-white border-t border-slate-200 flex items-center gap-2"
            >
              <input
                type="text"
                value={input}
                onChange={e => setInput(e.target.value)}
                disabled={isSending || isGenerating}
                placeholder="Nhập câu hỏi hoặc kích thước đất, số tầng..."
                className="flex-1 px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-100 focus:border-sky-600"
              />
              <button
                type="submit"
                disabled={!input.trim() || isSending || isGenerating}
                className="w-10 h-10 rounded-xl bg-sky-600 hover:bg-sky-700 text-white flex items-center justify-center shrink-0 transition-colors disabled:bg-slate-200 disabled:text-slate-400"
                aria-label="Gửi tin nhắn"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Bong bóng chào tự ẩn sau 5 giây + nút Robot nổi kéo thả được */}
      <motion.div
        drag
        dragMomentum={false}
        onDragStart={() => {
          draggingRef.current = true;
        }}
        onDragEnd={() => {
          setTimeout(() => {
            draggingRef.current = false;
          }, 80);
        }}
        className="pointer-events-auto flex items-end gap-2.5 cursor-grab active:cursor-grabbing select-none touch-none"
      >
        <AnimatePresence>
          {showGreeting && !open && (
            <motion.div
              initial={{ opacity: 0, x: 10, scale: 0.95 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              exit={{ opacity: 0, x: 8, scale: 0.95 }}
              className="relative max-w-[230px] bg-white border border-slate-200 rounded-2xl rounded-br-sm shadow-lg p-3 pr-8 text-xs text-slate-700 leading-snug"
            >
              <button
                type="button"
                onClick={e => {
                  e.stopPropagation();
                  setShowGreeting(false);
                }}
                className="absolute top-2 right-2 text-slate-400 hover:text-slate-700 leading-none text-base"
                aria-label="Đóng lời chào"
              >
                ×
              </button>
              Xin chào anh/chị! Cần tư vấn báo giá, hợp đồng hay tra đơn giá?
            </motion.div>
          )}
        </AnimatePresence>

        <button
          type="button"
          onClick={handleToggleOpen}
          aria-label={open ? 'Đóng trợ lý tư vấn Phố Xanh AI' : 'Mở trợ lý tư vấn Phố Xanh AI'}
          className="flex items-center gap-2.5 h-14 px-4 md:px-5 rounded-full bg-sky-600 hover:bg-sky-700 text-white shadow-xl ring-4 ring-sky-100 transition-transform hover:scale-105"
        >
          {open ? (
            <X className="w-6 h-6" />
          ) : (
            <>
              <Bot className="w-6 h-6 shrink-0" />
              <span className="hidden md:inline text-sm font-semibold whitespace-nowrap">
                Tư vấn AI
              </span>
            </>
          )}
        </button>
      </motion.div>
    </div>
  );
};
