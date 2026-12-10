'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ParentNotificationHistoryItem,
  ParentRecipientItem,
} from '@scms/shared';
import { Check, History, Mail, Send, X } from 'lucide-react';
import AppSelect from '@/components/AppSelect';
import DashboardShell from '@/components/DashboardShell';
import ExpandableSearch from '@/components/ExpandableSearch';
import TokenRichInput, { EMAIL_TOKEN_LABELS } from '@/components/TokenRichInput';
import { fetchWithAuth } from '@/lib/api';
import { useNotify } from '@/lib/useNotify';

interface EmailTemplate {
  key: string;
  label: string;
  subject: string;
  body: string;
}

const EMAIL_TEMPLATES: EmailTemplate[] = [
  {
    key: 'custom',
    label: 'Tùy chỉnh nội dung tự do',
    subject: '',
    body: '',
  },
  {
    key: 'cancel_session',
    label: 'Thông báo nghỉ sinh hoạt CLB',
    subject: 'Thông báo nghỉ buổi sinh hoạt CLB của học sinh {{studentName}}',
    body: 'Kính gửi Quý phụ huynh {{parentName}},\n\nNhà trường xin thông báo buổi sinh hoạt CLB sắp tới của học sinh {{studentName}} (MSHS: {{mshs}}, lớp {{className}}) sẽ tạm nghỉ theo lịch điều chỉnh của nhà trường.\n\nTrân trọng,\nBan Chủ nhiệm CLB',
  },
  {
    key: 'makeup_session',
    label: 'Thông báo lịch học bù CLB',
    subject: 'Thông báo lịch học bù CLB - Học sinh {{studentName}} ({{className}})',
    body: 'Kính gửi Quý phụ huynh {{parentName}},\n\nNhà trường xin thông báo lịch học bù CLB dành cho học sinh {{studentName}} (MSHS: {{mshs}}, lớp {{className}}). Quý phụ huynh vui lòng sắp xếp thời gian đưa đón học sinh đúng giờ.\n\nTrân trọng,\nBan Chủ nhiệm CLB',
  },
  {
    key: 'attendance_reminder',
    label: 'Nhắc nhở chuyên cần CLB',
    subject: 'Lưu ý chuyên cần CLB của học sinh {{studentName}}',
    body: 'Kính gửi Quý phụ huynh {{parentName}},\n\nQua theo dõi điểm danh, học sinh {{studentName}} (lớp {{className}}) đã vắng một số buổi sinh hoạt CLB gần đây. Quý phụ huynh vui lòng phối hợp cùng nhà trường nhắc nhở để em tham gia đầy đủ.\n\nTrân trọng,\nBan Chủ nhiệm CLB',
  },
  {
    key: 'transport_notice',
    label: 'Thông báo thay đổi xe tuyến',
    subject: 'Cập nhật lịch trình xe tuyến - Học sinh {{studentName}}',
    body: 'Kính gửi Quý phụ huynh {{parentName}},\n\nNhà trường xin gửi thông báo cập nhật liên quan đến tuyến xe đưa đón của học sinh {{studentName}} (lớp {{className}}). Mọi thắc mắc xin vui lòng liên hệ Văn phòng Quản lý xe tuyến.\n\nTrân trọng,\nBộ phận Xe tuyến',
  },
];

const STATUS_BADGE: Record<string, { label: string; cls: string }> = {
  SENT: {
    label: 'Đã gửi',
    cls: 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-400',
  },
  UNCONFIGURED: {
    label: 'Đã ghi nhận',
    cls: 'bg-sky-500/12 text-sky-700 dark:text-sky-400',
  },
  QUEUED: {
    label: 'Đang chờ',
    cls: 'bg-amber-500/12 text-amber-700 dark:text-amber-400',
  },
  FAILED: {
    label: 'Thất bại',
    cls: 'bg-red-500/12 text-red-700 dark:text-red-400',
  },
};

export default function ParentNotificationsPage() {
  const [activeTab, setActiveTab] = useState<'compose' | 'history'>('compose');

  // Compose state
  const [classes, setClasses] = useState<string[]>([]);
  const [recipients, setRecipients] = useState<ParentRecipientItem[]>([]);
  const [loadingRecipients, setLoadingRecipients] = useState(true);
  const [selectedClass, setSelectedClass] = useState('');
  const [search, setSearch] = useState('');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [templateKey, setTemplateKey] = useState('cancel_session');
  const [subject, setSubject] = useState(EMAIL_TEMPLATES[1].subject);
  const [body, setBody] = useState(EMAIL_TEMPLATES[1].body);
  const [sending, setSending] = useState(false);

  // History state
  const [history, setHistory] = useState<ParentNotificationHistoryItem[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [historySearch, setHistorySearch] = useState('');
  const [detailItem, setDetailItem] =
    useState<ParentNotificationHistoryItem | null>(null);

  const [notifyApi, contextHolder] = useNotify();

  const loadRecipients = useCallback(async () => {
    setLoadingRecipients(true);
    try {
      const res = await fetchWithAuth('/notifications/parents/recipients');
      if (!res.ok) {
        throw new Error('Không thể tải danh sách phụ huynh.');
      }
      const data = (await res.json()) as {
        classes: string[];
        recipients: ParentRecipientItem[];
      };
      setClasses(data.classes || []);
      setRecipients(data.recipients || []);
    } catch (err) {
      notifyApi.error({
        title: 'Lỗi tải danh sách',
        description: err instanceof Error ? err.message : 'Vui lòng thử lại.',
        placement: 'topRight',
      });
    } finally {
      setLoadingRecipients(false);
    }
  }, [notifyApi]);

  const loadHistory = useCallback(async () => {
    setLoadingHistory(true);
    try {
      const res = await fetchWithAuth('/notifications/parents/history');
      if (!res.ok) {
        throw new Error('Không thể tải lịch sử gửi email.');
      }
      const data = (await res.json()) as {
        history: ParentNotificationHistoryItem[];
      };
      setHistory(data.history || []);
    } catch (err) {
      notifyApi.error({
        title: 'Lỗi tải lịch sử',
        description: err instanceof Error ? err.message : 'Vui lòng thử lại.',
        placement: 'topRight',
      });
    } finally {
      setLoadingHistory(false);
    }
  }, [notifyApi]);

  useEffect(() => {
    loadRecipients();
  }, [loadRecipients]);

  useEffect(() => {
    if (activeTab === 'history') {
      loadHistory();
    }
  }, [activeTab, loadHistory]);

  const filteredRecipients = useMemo(() => {
    const q = search.trim().toLowerCase();
    return recipients.filter((r) => {
      if (selectedClass && r.className !== selectedClass) return false;
      if (!q) return true;
      return (
        r.studentName.toLowerCase().includes(q) ||
        r.mshs.toLowerCase().includes(q) ||
        r.parentName.toLowerCase().includes(q) ||
        (r.parentEmail || '').toLowerCase().includes(q)
      );
    });
  }, [recipients, selectedClass, search]);

  const allFilteredSelected =
    filteredRecipients.length > 0 &&
    filteredRecipients.every((r) => selectedIds.has(r.studentId));

  const toggleSelectAll = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allFilteredSelected) {
        filteredRecipients.forEach((r) => next.delete(r.studentId));
      } else {
        filteredRecipients.forEach((r) => next.add(r.studentId));
      }
      return next;
    });
  };

  const toggleStudent = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleTemplateChange = (key: string) => {
    setTemplateKey(key);
    const tpl = EMAIL_TEMPLATES.find((t) => t.key === key);
    if (tpl && key !== 'custom') {
      setSubject(tpl.subject);
      setBody(tpl.body);
    }
  };

  const previewRecipient = useMemo(
    () => recipients.find((r) => selectedIds.has(r.studentId)) || recipients[0],
    [recipients, selectedIds],
  );

  const previewBody = useMemo(() => {
    if (!previewRecipient) return body;
    return body
      .replace(/\{\{parentName\}\}/g, previewRecipient.parentName)
      .replace(/\{\{studentName\}\}/g, previewRecipient.studentName)
      .replace(/\{\{mshs\}\}/g, previewRecipient.mshs)
      .replace(/\{\{className\}\}/g, previewRecipient.className);
  }, [body, previewRecipient]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedIds.size === 0) {
      notifyApi.warning({
        title: 'Chưa chọn phụ huynh',
        description: 'Vui lòng tick chọn ít nhất một phụ huynh để gửi email.',
        placement: 'topRight',
      });
      return;
    }

    setSending(true);
    try {
      const res = await fetchWithAuth('/notifications/parents/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          studentIds: Array.from(selectedIds),
          subject,
          body,
        }),
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { message?: string };
        throw new Error(err.message || 'Không thể gửi email.');
      }
      const result = (await res.json()) as {
        total: number;
        sentCount: number;
        unconfiguredCount: number;
        failedCount: number;
      };
      const sentTotal = result.total - result.failedCount;
      notifyApi.success({
        title: 'Đã gửi thông báo',
        description:
          result.failedCount === 0
            ? `Đã gửi thông báo tới ${result.total} phụ huynh.`
            : sentTotal > 0
              ? `Đã gửi thông báo tới ${sentTotal} phụ huynh (${result.failedCount} học sinh chưa có email).`
              : 'Không thể gửi do phụ huynh chưa cập nhật địa chỉ email.',
        placement: 'topRight',
      });
      setSelectedIds(new Set());
      setActiveTab('history');
    } catch (err) {
      notifyApi.error({
        title: 'Gửi email thất bại',
        description: err instanceof Error ? err.message : 'Vui lòng thử lại.',
        placement: 'topRight',
      });
    } finally {
      setSending(false);
    }
  };

  const filteredHistory = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    if (!q) return history;
    return history.filter(
      (h) =>
        h.recipient.toLowerCase().includes(q) ||
        (h.recipientName || '').toLowerCase().includes(q) ||
        h.subject.toLowerCase().includes(q),
    );
  }, [history, historySearch]);

  return (
    <DashboardShell hideHeader>
      {() => (
        <div className="mx-auto max-w-6xl space-y-6 pt-2">
          {contextHolder}

          <h1 className="font-display text-3xl font-extrabold tracking-tight text-[#0B0D12] dark:text-white sm:text-4xl">
            Thông Báo Phụ Huynh
          </h1>

          {/* Tabs */}
          <div className="border-b border-black/10 dark:border-white/10">
            <nav className="flex items-center gap-6">
              {[
                {
                  key: 'compose' as const,
                  label: 'Soạn & Gửi Email',
                  icon: <Mail className="h-4 w-4" />,
                },
                {
                  key: 'history' as const,
                  label: 'Lịch sử đã gửi',
                  icon: <History className="h-4 w-4" />,
                },
              ].map((tab) => {
                const active = activeTab === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setActiveTab(tab.key)}
                    className={`relative inline-flex cursor-pointer items-center gap-2 pb-3 text-sm font-semibold transition ${
                      active
                        ? 'text-[#F37021]'
                        : 'text-black/55 hover:text-[#0B0D12] dark:text-white/60 dark:hover:text-white'
                    }`}
                  >
                    {tab.icon}
                    <span>{tab.label}</span>
                    {active && (
                      <span className="absolute inset-x-0 bottom-0 h-[2px] rounded-full bg-[#F37021]" />
                    )}
                  </button>
                );
              })}
            </nav>
          </div>

          {activeTab === 'compose' ? (
            <div className="grid gap-5 lg:grid-cols-12">
              {/* Recipient Selection */}
              <div className="space-y-3 rounded-2xl border border-black/10 bg-white p-5 dark:border-white/10 dark:bg-[#161B22] lg:col-span-5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-black/60 dark:text-white/60">
                    Chọn phụ huynh ({selectedIds.size})
                  </span>
                  <button
                    type="button"
                    onClick={toggleSelectAll}
                    className="cursor-pointer text-xs font-bold text-[#F37021] hover:underline"
                  >
                    {allFilteredSelected ? 'Bỏ chọn tất cả' : 'Chọn tất cả'}
                  </button>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <AppSelect
                    variant="pill"
                    size="sm"
                    value={selectedClass}
                    onChange={setSelectedClass}
                    options={[
                      { value: '', label: 'Tất cả các lớp' },
                      ...classes.map((c) => ({ value: c, label: `Lớp ${c}` })),
                    ]}
                    className="min-w-[135px] shrink-0"
                  />
                  <ExpandableSearch
                    value={search}
                    onChange={setSearch}
                    expandedWidthClass="w-44 sm:w-48"
                    placeholder="Tìm phụ huynh..."
                  />
                </div>

                {loadingRecipients ? (
                  <div className="animate-pulse space-y-2.5 pt-2">
                    {Array.from({ length: 6 }).map((_, i) => (
                      <div
                        key={i}
                        className="h-14 rounded-xl bg-black/[0.06] dark:bg-white/[0.06]"
                      />
                    ))}
                  </div>
                ) : (
                  <div className="max-h-[430px] space-y-1.5 overflow-y-auto pr-1">
                    {filteredRecipients.map((r) => {
                      const checked = selectedIds.has(r.studentId);
                      return (
                        <button
                          key={r.studentId}
                          type="button"
                          onClick={() => toggleStudent(r.studentId)}
                          className={`flex w-full cursor-pointer items-start gap-3 rounded-xl border p-3 text-left transition ${
                            checked
                              ? 'border-[#F37021] bg-orange-50/40 dark:bg-[#F37021]/10'
                              : 'border-black/8 bg-[#FAF9F7] hover:border-black/20 dark:border-white/10 dark:bg-[#0E1117]'
                          }`}
                        >
                          <span
                            className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border transition ${
                              checked
                                ? 'border-[#F37021] bg-[#F37021] text-white'
                                : 'border-black/25 bg-white dark:border-white/25 dark:bg-transparent'
                            }`}
                          >
                            {checked && <Check className="h-3 w-3" />}
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="truncate text-xs font-bold text-[#0B0D12] dark:text-white">
                                {r.parentName}
                              </span>
                              <span className="shrink-0 font-mono text-[10px] font-semibold text-[#F37021]">
                                {r.className}
                              </span>
                            </div>
                            <div className="truncate text-[11px] text-black/65 dark:text-white/65">
                              PH em {r.studentName} ({r.mshs})
                            </div>
                            <div className="truncate text-[11px] text-black/45 dark:text-white/45">
                              {r.parentEmail || `Chưa có email • ${r.parentPhone}`}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Email Composer */}
              <form
                onSubmit={handleSend}
                className="space-y-4 rounded-2xl border border-black/10 bg-white p-5 dark:border-white/10 dark:bg-[#161B22] lg:col-span-7"
              >
                <div>
                  <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-black/60 dark:text-white/60">
                    Mẫu thông báo
                  </label>
                  <AppSelect
                    value={templateKey}
                    onChange={handleTemplateChange}
                    popupMatchSelectWidth
                    className="w-full"
                    options={EMAIL_TEMPLATES.map((t) => ({
                      value: t.key,
                      label: t.label,
                    }))}
                  />
                </div>

                <div>
                  <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                    <label className="text-xs font-bold uppercase tracking-wider text-black/60 dark:text-white/60">
                      Tiêu đề Email
                    </label>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {Object.entries(EMAIL_TOKEN_LABELS).map(([token, label]) => (
                        <span
                          key={token}
                          draggable
                          onDragStart={(e) => {
                            e.dataTransfer.setData('text/plain', token);
                            e.dataTransfer.effectAllowed = 'copy';
                          }}
                          title="Kéo thả vào tiêu đề hoặc nội dung"
                          className="cursor-grab select-none rounded-[4px] bg-[#EFEFEF] px-1.5 py-0.5 font-mono text-[12px] font-medium text-[#EB5757] transition hover:opacity-85 active:cursor-grabbing dark:bg-[#2F2F2F] dark:text-[#FF6B6B]"
                        >
                          {label}
                        </span>
                      ))}
                    </div>
                  </div>
                  <TokenRichInput
                    value={subject}
                    onChange={setSubject}
                    placeholder="Nhập tiêu đề email..."
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-black/60 dark:text-white/60">
                    Nội dung Email
                  </label>
                  <TokenRichInput
                    multiline
                    value={body}
                    onChange={setBody}
                    placeholder="Nhập nội dung gửi tới phụ huynh..."
                  />
                </div>

                {previewRecipient && (subject.trim() || body.trim()) && (
                  <div className="rounded-xl border border-black/8 bg-[#FAF9F7] p-4 dark:border-white/10 dark:bg-[#0E1117]">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-[#F37021]">
                      Xem trước ({previewRecipient.parentName})
                    </div>
                    <div className="mt-2 space-y-2 text-xs leading-relaxed text-black/80 dark:text-white/80">
                      {subject.trim() && (
                        <div className="border-b border-black/8 pb-2 font-semibold text-[#0B0D12] dark:border-white/10 dark:text-white">
                          {subject
                            .split(/(\{\{(?:parentName|studentName|mshs|className)\}\})/g)
                            .map((part, idx) => {
                              const map: Record<string, string> = {
                                '{{parentName}}': previewRecipient.parentName,
                                '{{studentName}}': previewRecipient.studentName,
                                '{{mshs}}': previewRecipient.mshs,
                                '{{className}}': previewRecipient.className,
                              };
                              return map[part] ? (
                                <span key={idx} className="font-bold text-[#F37021]">
                                  {map[part]}
                                </span>
                              ) : (
                                <span key={idx}>{part}</span>
                              );
                            })}
                        </div>
                      )}
                      {body.trim() && (
                        <div className="whitespace-pre-wrap">
                          {body
                            .split(/(\{\{(?:parentName|studentName|mshs|className)\}\})/g)
                            .map((part, idx) => {
                              const map: Record<string, string> = {
                                '{{parentName}}': previewRecipient.parentName,
                                '{{studentName}}': previewRecipient.studentName,
                                '{{mshs}}': previewRecipient.mshs,
                                '{{className}}': previewRecipient.className,
                              };
                              return map[part] ? (
                                <span key={idx} className="font-bold text-[#F37021]">
                                  {map[part]}
                                </span>
                              ) : (
                                <span key={idx}>{part}</span>
                              );
                            })}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                <div className="flex justify-end border-t border-black/10 pt-4 dark:border-white/10">
                  <button
                    type="submit"
                    disabled={sending}
                    className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-[#F37021] px-6 py-2.5 text-xs font-bold text-white transition hover:bg-[#d95f18] disabled:opacity-60"
                  >
                    <Send className="h-3.5 w-3.5" />
                    <span>
                      {sending
                        ? 'Đang gửi email...'
                        : `Gửi tới ${selectedIds.size} phụ huynh`}
                    </span>
                  </button>
                </div>
              </form>
            </div>
          ) : (
            /* History Tab */
            <div className="space-y-4">
              <div className="flex justify-end">
                <ExpandableSearch
                  value={historySearch}
                  onChange={setHistorySearch}
                  placeholder="Tìm email, tên phụ huynh, tiêu đề..."
                />
              </div>

              {loadingHistory ? (
                <div className="overflow-hidden rounded-2xl border border-black/10 bg-white p-5 dark:border-white/10 dark:bg-[#161B22]">
                  <div className="animate-pulse space-y-3.5">
                    {Array.from({ length: 5 }).map((_, i) => (
                      <div
                        key={i}
                        className="h-12 rounded-xl bg-black/[0.06] dark:bg-white/[0.06]"
                      />
                    ))}
                  </div>
                </div>
              ) : filteredHistory.length === 0 ? (
                <div className="rounded-2xl border border-black/10 bg-white p-12 text-center text-sm text-black/55 dark:border-white/10 dark:bg-[#161B22] dark:text-white/55">
                  Chưa có lịch sử gửi thông báo nào.
                </div>
              ) : (
                <div className="overflow-hidden rounded-2xl border border-black/10 bg-white dark:border-white/10 dark:bg-[#161B22]">
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-left text-sm">
                      <thead>
                        <tr className="border-b border-black/10 bg-[#FAF9F7] text-xs font-bold uppercase tracking-wider text-black/65 dark:border-white/10 dark:bg-[#0E1117] dark:text-white/65">
                          <th className="px-5 py-3.5">Thời gian</th>
                          <th className="px-5 py-3.5">Người nhận</th>
                          <th className="px-5 py-3.5">Tiêu đề</th>
                          <th className="px-5 py-3.5">Trạng thái</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-black/5 dark:divide-white/10">
                        {filteredHistory.map((item) => {
                          const badge =
                            STATUS_BADGE[item.status] || STATUS_BADGE.QUEUED;
                          return (
                            <tr
                              key={item.id}
                              onClick={() => setDetailItem(item)}
                              className="cursor-pointer transition hover:bg-black/[0.02] dark:hover:bg-white/[0.03]"
                            >
                              <td className="whitespace-nowrap px-5 py-3.5 font-mono text-xs text-black/60 dark:text-white/60">
                                {new Date(item.createdAt).toLocaleString('vi-VN')}
                              </td>
                              <td className="px-5 py-3.5">
                                <div className="text-xs font-bold text-[#0B0D12] dark:text-white">
                                  {item.recipientName || 'Phụ huynh'}
                                </div>
                                <div className="text-[11px] text-black/55 dark:text-white/55">
                                  {item.recipient}
                                </div>
                              </td>
                              <td className="max-w-xs truncate px-5 py-3.5 text-xs font-semibold">
                                {item.subject}
                              </td>
                              <td className="whitespace-nowrap px-5 py-3.5">
                                <span
                                  className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${badge.cls}`}
                                >
                                  {badge.label}
                                </span>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* History Detail Modal */}
          {detailItem && (
            <div
              onClick={() => setDetailItem(null)}
              className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-lg overflow-hidden rounded-3xl border border-black/10 bg-white shadow-2xl dark:border-white/10 dark:bg-[#161B22]"
              >
                <div className="flex items-center justify-between border-b border-black/10 px-6 py-4 dark:border-white/10">
                  <h3 className="font-display text-base font-bold text-[#0B0D12] dark:text-white">
                    Chi tiết thông báo đã gửi
                  </h3>
                  <button
                    type="button"
                    onClick={() => setDetailItem(null)}
                    className="cursor-pointer rounded-full bg-neutral-200 p-1.5 text-[#0B0D12] hover:bg-neutral-300 dark:bg-white/10 dark:text-white dark:hover:bg-white/20"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <div className="space-y-3 p-6 text-sm">
                  <div>
                    <div className="text-xs font-bold text-black/50 dark:text-white/50">
                      Người nhận
                    </div>
                    <div className="font-semibold text-[#0B0D12] dark:text-white">
                      {detailItem.recipientName} ({detailItem.recipient})
                    </div>
                  </div>
                  <div>
                    <div className="text-xs font-bold text-black/50 dark:text-white/50">
                      Tiêu đề
                    </div>
                    <div className="font-semibold text-[#0B0D12] dark:text-white">
                      {detailItem.subject}
                    </div>
                  </div>
                  <div className="rounded-2xl bg-[#FAF9F7] p-4 dark:bg-[#0E1117]">
                    <pre className="whitespace-pre-wrap font-sans text-xs leading-relaxed text-black/80 dark:text-white/80">
                      {detailItem.body}
                    </pre>
                  </div>
                  {detailItem.statusDetail && (
                    <div className="text-xs text-black/55 dark:text-white/55">
                      Ghi chú hệ thống: {detailItem.statusDetail}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </DashboardShell>
  );
}

