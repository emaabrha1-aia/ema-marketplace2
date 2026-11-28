import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Ban,
  Flag,
  ImagePlus,
  Loader2,
  MessageCircle,
  Phone,
  Send,
  ShieldCheck,
  Unlock,
} from 'lucide-react';
import {
  BlockedUser,
  ChatMessage,
  ChatThread,
  Language,
  SCHEMA_LIMITS,
  UserProfile,
} from '../types/marketplace';
import {
  blockUser,
  markChatAsRead,
  sendChatMessage,
  subscribeChatMessages,
  unblockUser,
} from '../lib/firestoreService';
import { uploadProductImage } from '../lib/firebase';
import { formatETB, useT } from '../i18n/translations';

interface MessagesViewProps {
  chats: ChatThread[];
  blockedUsers: BlockedUser[];
  profile: UserProfile | null;
  lang: Language;
  initialChatId?: string | null;
  onRequireSignIn: () => void;
  onReportAccount: (target: { uid: string; name: string }) => void;
  onNotify: (msg: string) => void;
}

export const MessagesView: React.FC<MessagesViewProps> = ({
  chats,
  blockedUsers,
  profile,
  lang,
  initialChatId,
  onRequireSignIn,
  onReportAccount,
  onNotify,
}) => {
  const t = useT(lang);
  const [selectedChatId, setSelectedChatId] = useState<string | null>(initialChatId || null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (initialChatId) setSelectedChatId(initialChatId);
  }, [initialChatId]);

  const activeChat = chats.find((c) => c.id === selectedChatId) || null;

  useEffect(() => {
    if (!activeChat || !profile) {
      setMessages([]);
      return;
    }
    void markChatAsRead(activeChat, profile.uid);
    const unsub = subscribeChatMessages(activeChat, profile.uid, setMessages);
    return () => unsub();
  }, [activeChat?.id, profile?.uid]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  if (!profile) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center">
        <div className="w-14 h-14 rounded-2xl bg-emerald-50 text-emerald-700 flex items-center justify-center mx-auto mb-4">
          <MessageCircle className="w-7 h-7" />
        </div>
        <h1 className="font-display text-2xl font-bold text-slate-950">{t('messagesTitle')}</h1>
        <p className="mt-2 text-sm text-slate-600">{t('signInRequired')}</p>
        <button
          type="button"
          onClick={onRequireSignIn}
          className="mt-6 min-h-[46px] px-6 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 cursor-pointer"
        >
          {t('signInGoogle')}
        </button>
      </div>
    );
  }

  const peerUid = activeChat
    ? activeChat.buyerId === profile.uid
      ? activeChat.sellerId
      : activeChat.buyerId
    : '';
  const peerName = activeChat
    ? activeChat.buyerId === profile.uid
      ? activeChat.sellerName
      : activeChat.buyerName
    : '';
  const isPeerBlocked = Boolean(
    peerUid && blockedUsers.some((b) => b.blockedUserId === peerUid)
  );
  const canCallSeller = Boolean(
    activeChat && activeChat.buyerId === profile.uid && activeChat.sellerPhone
  );

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeChat || !draft.trim() || sending || isPeerBlocked) return;
    setSending(true);
    setSendError(null);
    const textToSend = draft.trim();
    setDraft('');
    try {
      await sendChatMessage(activeChat, profile, textToSend);
    } catch (err) {
      setDraft(textToSend);
      setSendError(err instanceof Error ? err.message : 'Failed to send message.');
    } finally {
      setSending(false);
    }
  };

  const handleSendPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !activeChat || isPeerBlocked) return;
    if (!file.type.startsWith('image/')) return;
    setUploadingPhoto(true);
    setSendError(null);
    try {
      const { url } = await uploadProductImage(file, profile.uid);
      await sendChatMessage(activeChat, profile, draft.trim(), url);
      setDraft('');
    } catch (err) {
      setSendError(err instanceof Error ? err.message : 'Failed to share photo.');
    } finally {
      setUploadingPhoto(false);
      e.target.value = '';
    }
  };

  const handleToggleBlock = async () => {
    if (!peerUid) return;
    try {
      if (isPeerBlocked) {
        await unblockUser(profile.uid, peerUid);
        onNotify(lang === 'am' ? 'እገዳው ተነስቷል።' : `Unblocked ${peerName}.`);
      } else {
        await blockUser(profile.uid, peerUid, peerName);
        onNotify(lang === 'am' ? `${peerName} ታግዷል።` : `Blocked ${peerName}.`);
      }
    } catch (err) {
      setSendError(err instanceof Error ? err.message : 'Unable to update block status.');
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-24 md:pb-12">
      <h1 className="font-display text-2xl font-extrabold text-slate-950 mb-5">
        {t('messagesTitle')}
      </h1>

      <div className="grid grid-cols-1 md:grid-cols-12 rounded-2xl border border-slate-200 bg-white overflow-hidden min-h-[540px] max-h-[76vh]">
        {/* Thread List */}
        <div
          className={`md:col-span-4 border-r border-slate-200 flex flex-col overflow-y-auto ${
            activeChat ? 'hidden md:flex' : 'flex'
          }`}
        >
          {chats.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
              <MessageCircle className="w-8 h-8 text-slate-300 mb-3" />
              <p className="text-sm font-semibold text-slate-900">{t('noMessagesYet')}</p>
              <p className="mt-1 text-xs text-slate-500 max-w-xs">{t('noMessagesHint')}</p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {chats.map((chat) => {
                const isBuyer = chat.buyerId === profile.uid;
                const name = isBuyer ? chat.sellerName : chat.buyerName;
                const unread = isBuyer ? chat.unreadByBuyer : chat.unreadBySeller;
                const isSelected = chat.id === activeChat?.id;

                return (
                  <button
                    key={chat.id}
                    type="button"
                    onClick={() => setSelectedChatId(chat.id)}
                    className={`w-full p-4 text-left flex items-start gap-3 transition-colors cursor-pointer ${
                      isSelected ? 'bg-emerald-50/70' : 'hover:bg-slate-50'
                    }`}
                  >
                    {chat.listingImage ? (
                      <img
                        src={chat.listingImage}
                        alt={chat.listingTitle}
                        referrerPolicy="no-referrer"
                        className="w-12 h-12 rounded-xl object-cover border border-slate-200 shrink-0"
                      />
                    ) : (
                      <div className="w-12 h-12 rounded-xl bg-slate-100 shrink-0" />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-bold text-slate-900 truncate">{name}</span>
                        {unread > 0 && (
                          <span className="px-1.5 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-bold tabular-nums">
                            {unread}
                          </span>
                        )}
                      </div>
                      <p className="text-xs font-medium text-emerald-800 truncate mt-0.5">
                        {chat.listingTitle}
                      </p>
                      <p className="text-xs text-slate-500 truncate mt-0.5">
                        {chat.lastMessage || formatETB(chat.listingPrice, lang)}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Active Conversation Pane */}
        <div
          className={`md:col-span-8 flex flex-col bg-slate-50/40 ${
            activeChat ? 'flex' : 'hidden md:flex'
          }`}
        >
          {!activeChat ? (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-slate-500">
              <MessageCircle className="w-10 h-10 text-slate-300 mb-3" />
              <p className="text-sm font-medium">
                {lang === 'am' ? 'ውይይት ለመክፈት ከዝርዝሩ ይምረጡ' : 'Select a conversation to start messaging'}
              </p>
            </div>
          ) : (
            <>
              {/* Conversation Header with Contact, Block & Report Controls */}
              <div className="px-4 py-3 bg-white border-b border-slate-200 flex items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-3 min-w-0">
                  <button
                    type="button"
                    onClick={() => setSelectedChatId(null)}
                    className="md:hidden min-h-[40px] min-w-[40px] rounded-xl text-slate-700 hover:bg-slate-100 flex items-center justify-center cursor-pointer shrink-0"
                    aria-label={t('back')}
                  >
                    <ArrowLeft className="w-5 h-5" />
                  </button>
                  {activeChat.listingImage && (
                    <img
                      src={activeChat.listingImage}
                      alt={activeChat.listingTitle}
                      referrerPolicy="no-referrer"
                      className="w-10 h-10 rounded-lg object-cover border border-slate-200 shrink-0"
                    />
                  )}
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-slate-950 truncate">{peerName}</p>
                    <p className="text-xs text-slate-500 truncate tabular-nums">
                      {activeChat.listingTitle} · {formatETB(activeChat.listingPrice, lang)}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {canCallSeller && (
                    <a
                      href={`tel:${activeChat.sellerPhone.replace(/[^+\d]/g, '')}`}
                      title={t('callSeller')}
                      className="min-h-[36px] px-2.5 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 text-xs font-semibold inline-flex items-center gap-1"
                    >
                      <Phone className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">{t('callSeller')}</span>
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={handleToggleBlock}
                    title={isPeerBlocked ? t('unblockUser') : t('blockUser')}
                    className={`min-h-[36px] px-2.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1 cursor-pointer ${
                      isPeerBlocked
                        ? 'border-amber-300 bg-amber-50 text-amber-800'
                        : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {isPeerBlocked ? <Unlock className="w-3.5 h-3.5" /> : <Ban className="w-3.5 h-3.5" />}
                    <span className="hidden sm:inline">
                      {isPeerBlocked ? t('unblockUser') : t('blockUser')}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onReportAccount({ uid: peerUid, name: peerName })}
                    title={t('reportAccount')}
                    className="min-h-[36px] px-2.5 rounded-lg border border-rose-200 text-rose-700 hover:bg-rose-50 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Flag className="w-3.5 h-3.5" />
                    <span className="hidden lg:inline">{t('reportAccount')}</span>
                  </button>
                </div>
              </div>

              {/* Privacy & Safety Reminder */}
              <div className="px-4 py-2 bg-emerald-50/70 border-b border-emerald-100 text-[11px] text-emerald-900 flex items-center gap-2 shrink-0">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                <span>{t('safetyTip3')}</span>
              </div>

              {/* Messages Feed */}
              <div className="flex-1 overflow-y-auto p-4 space-y-3">
                {messages.length === 0 ? (
                  <p className="text-center text-xs text-slate-500 py-8">
                    {lang === 'am'
                      ? 'የመጀመሪያ መልዕክትዎን ወይም ፎቶ በመላክ ውይይቱን ይጀምሩ።'
                      : 'Send a message or photo to ask about availability, condition, or public meetup location.'}
                  </p>
                ) : (
                  messages.map((msg) => {
                    const isMine = msg.senderId === profile.uid;
                    return (
                      <div
                        key={msg.id}
                        className={`flex ${isMine ? 'justify-end' : 'justify-start'}`}
                      >
                        <div
                          className={`max-w-[78%] rounded-2xl text-sm leading-relaxed overflow-hidden ${
                            isMine
                              ? 'bg-emerald-600 text-white rounded-br-md'
                              : 'bg-white border border-slate-200 text-slate-900 rounded-bl-md'
                          }`}
                        >
                          {msg.imageUrl && (
                            <img
                              src={msg.imageUrl}
                              alt={t('photoMessageLabel')}
                              referrerPolicy="no-referrer"
                              className="w-full max-w-[280px] max-h-64 object-cover bg-slate-100"
                            />
                          )}
                          {msg.text && (
                            <p className="px-4 py-2.5 whitespace-pre-wrap break-words">{msg.text}</p>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
                <div ref={endRef} />
              </div>

              {sendError && (
                <div className="px-4 py-1.5 bg-rose-50 text-rose-700 text-xs">{sendError}</div>
              )}

              {/* Message Composer with Image Sharing */}
              {isPeerBlocked ? (
                <div className="p-3.5 bg-amber-50 border-t border-amber-200 text-xs text-amber-900 flex items-center justify-between gap-3">
                  <span>{t('userBlockedNotice')}</span>
                  <button
                    type="button"
                    onClick={handleToggleBlock}
                    className="rounded-lg bg-amber-900 text-white px-3 py-1.5 font-semibold shrink-0"
                  >
                    {t('unblockUser')}
                  </button>
                </div>
              ) : (
                <form
                  onSubmit={handleSend}
                  className="p-3 bg-white border-t border-slate-200 flex items-center gap-2 shrink-0"
                >
                  <label
                    title={t('attachImage')}
                    className="min-h-[44px] min-w-[44px] rounded-xl border border-slate-200 bg-slate-50 hover:bg-emerald-50 hover:border-emerald-300 text-slate-600 hover:text-emerald-700 flex items-center justify-center cursor-pointer transition-colors shrink-0"
                  >
                    {uploadingPhoto ? (
                      <Loader2 className="w-4 h-4 animate-spin text-emerald-600" />
                    ) : (
                      <ImagePlus className="w-5 h-5" />
                    )}
                    <input
                      type="file"
                      accept="image/*"
                      disabled={uploadingPhoto || sending}
                      onChange={handleSendPhoto}
                      className="hidden"
                    />
                  </label>
                  <input
                    type="text"
                    maxLength={SCHEMA_LIMITS.MESSAGE_MAX}
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    placeholder={t('typeMessage')}
                    className="flex-1 min-h-[44px] px-4 rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-900 focus:outline-none focus:bg-white focus:border-emerald-600"
                  />
                  <button
                    type="submit"
                    disabled={!draft.trim() || sending || uploadingPhoto}
                    className="min-h-[44px] px-4 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 disabled:opacity-50 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Send className="w-4 h-4" />
                    <span className="hidden sm:inline">{t('send')}</span>
                  </button>
                </form>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
