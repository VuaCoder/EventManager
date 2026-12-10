'use client';

import { useCallback, useEffect, useState } from 'react';
import { ClubMediaPostItem, ScheduleClubOption } from '@scms/shared';
import { Megaphone, Plus, X } from 'lucide-react';
import AppSelect from '@/components/AppSelect';
import DashboardShell from '@/components/DashboardShell';
import { fetchWithAuth } from '@/lib/api';
import { useNotify } from '@/lib/useNotify';

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

export default function ClubMediaPage() {
  const [posts, setPosts] = useState<ClubMediaPostItem[]>([]);
  const [clubs, setClubs] = useState<ScheduleClubOption[]>([]);
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [clubId, setClubId] = useState('');
  const [content, setContent] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [notifyApi, contextHolder] = useNotify();

  const loadPosts = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchWithAuth('/schedule/media-posts');
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { message?: string };
        throw new Error(err.message || 'Không thể tải bài truyền thông.');
      }
      const data = (await res.json()) as {
        posts: ClubMediaPostItem[];
        clubs: ScheduleClubOption[];
      };
      setPosts(data.posts || []);
      setClubs(data.clubs || []);
    } catch (err) {
      notifyApi.error({
        title: 'Lỗi tải dữ liệu',
        description: err instanceof Error ? err.message : 'Vui lòng thử lại.',
        placement: 'topRight',
      });
    } finally {
      setLoading(false);
    }
  }, [notifyApi]);

  useEffect(() => {
    loadPosts();
  }, [loadPosts]);

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !content.trim()) return;
    setSubmitting(true);
    try {
      const res = await fetchWithAuth('/schedule/media-posts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: title.trim(),
          content: content.trim(),
          ...(clubId ? { clubId } : {}),
        }),
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { message?: string };
        throw new Error(err.message || 'Đăng bài thất bại.');
      }

      notifyApi.success({
        title: 'Đã đăng bài truyền thông',
        placement: 'topRight',
      });
      setTitle('');
      setContent('');
      setClubId('');
      setModalOpen(false);
      await loadPosts();
    } catch (err) {
      notifyApi.error({
        title: 'Đăng bài thất bại',
        description: err instanceof Error ? err.message : 'Vui lòng thử lại.',
        placement: 'topRight',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <DashboardShell hideHeader>
      {() => (
        <div className="mx-auto max-w-5xl space-y-6 pt-2">
          {contextHolder}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <h1 className="font-display text-3xl font-extrabold tracking-tight text-[#0B0D12] dark:text-white sm:text-4xl">
              Truyền Thông Hoạt Động
            </h1>

            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-[#F37021] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#d95f18]"
            >
              <Plus className="h-4 w-4" />
              <span>Đăng bài mới</span>
            </button>
          </div>

          {loading ? (
            <div className="grid gap-4 md:grid-cols-2">
              {Array.from({ length: 4 }).map((_, i) => (
                <div
                  key={i}
                  className="animate-pulse space-y-3 rounded-2xl border border-black/10 bg-white p-5 dark:border-white/10 dark:bg-[#161B22]"
                >
                  <div className="flex items-center justify-between">
                    <div className="h-5 w-24 rounded-full bg-black/[0.08] dark:bg-white/[0.08]" />
                    <div className="h-3.5 w-20 rounded bg-black/[0.06] dark:bg-white/[0.06]" />
                  </div>
                  <div className="h-5 w-3/4 rounded bg-black/[0.08] dark:bg-white/[0.08]" />
                  <div className="space-y-1.5">
                    <div className="h-3.5 w-full rounded bg-black/[0.05] dark:bg-white/[0.05]" />
                    <div className="h-3.5 w-5/6 rounded bg-black/[0.05] dark:bg-white/[0.05]" />
                  </div>
                </div>
              ))}
            </div>
          ) : posts.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-black/10 bg-white py-20 text-center dark:border-white/10 dark:bg-[#161B22]">
              <Megaphone className="h-10 w-10 text-black/20 dark:text-white/20" />
              <p className="mt-3 text-sm font-semibold opacity-60">
                Chưa có thông tin truyền thông nào được đăng tải
              </p>
            </div>
          ) : (
            <div className="divide-y divide-black/10 overflow-hidden rounded-2xl border border-black/10 bg-white dark:divide-white/10 dark:border-white/10 dark:bg-[#161B22]">
              {posts.map((post) => (
                <article
                  key={post.id}
                  className="flex flex-col gap-5 p-6 sm:flex-row sm:items-start"
                >
                  {post.imageUrl && (
                    <div className="aspect-[16/10] w-full shrink-0 overflow-hidden rounded-xl bg-black/5 sm:w-56">
                      <img
                        src={post.imageUrl}
                        alt={post.title}
                        className="h-full w-full object-cover"
                      />
                    </div>
                  )}

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
                      {post.clubName && (
                        <span className="rounded-full bg-[#F37021]/12 px-2.5 py-0.5 text-[#F37021]">
                          {post.clubName}
                        </span>
                      )}
                      <span className="font-mono opacity-50">
                        {formatDate(post.publishedAt || post.createdAt)}
                      </span>
                    </div>

                    <h2 className="mt-2 font-display text-lg font-bold tracking-tight">
                      {post.title}
                    </h2>

                    <p className="mt-2 whitespace-pre-line text-sm leading-relaxed opacity-75">
                      {post.content}
                    </p>

                    <div className="mt-3 text-xs font-medium opacity-55">
                      Đăng bởi: {post.authorName}
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}

          {modalOpen && (
            <div
              onClick={() => setModalOpen(false)}
              className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-lg overflow-hidden rounded-3xl border border-black/10 bg-white shadow-2xl dark:border-white/10 dark:bg-[#161B22]"
              >
                <div className="flex items-center justify-between border-b border-black/10 px-6 py-4 dark:border-white/10">
                  <h3 className="font-display text-lg font-bold">
                    Đăng bài truyền thông
                  </h3>
                  <button
                    type="button"
                    onClick={() => setModalOpen(false)}
                    className="cursor-pointer rounded-full bg-neutral-200 p-1.5 text-[#0B0D12] hover:bg-neutral-300 dark:bg-white/10 dark:text-white dark:hover:bg-white/20"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <form onSubmit={handlePublish} className="space-y-4 p-6">
                  <div>
                    <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider opacity-60">
                      Câu lạc bộ (tuỳ chọn)
                    </label>
                    <AppSelect
                      value={clubId}
                      onChange={setClubId}
                      popupMatchSelectWidth
                      className="w-full"
                      options={[
                        { value: '', label: 'Chung toàn trường' },
                        ...clubs.map((c) => ({
                          value: c.id,
                          label: c.name,
                        })),
                      ]}
                    />
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider opacity-60">
                      Tiêu đề bài viết
                    </label>
                    <input
                      type="text"
                      required
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="Nhập tiêu đề hoạt động..."
                      className="w-full rounded-xl border border-black/15 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#F37021] dark:border-white/15 dark:bg-[#0E1117]"
                    />
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider opacity-60">
                      Nội dung
                    </label>
                    <textarea
                      rows={4}
                      required
                      value={content}
                      onChange={(e) => setContent(e.target.value)}
                      placeholder="Chia sẻ thông tin hoạt động nổi bật..."
                      className="w-full rounded-xl border border-black/15 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#F37021] dark:border-white/15 dark:bg-[#0E1117]"
                    />
                  </div>

                  <div className="flex justify-end border-t border-black/10 pt-4 dark:border-white/10">
                    <button
                      type="submit"
                      disabled={submitting}
                      className="cursor-pointer rounded-xl bg-[#F37021] px-5 py-2.5 text-xs font-bold text-white transition hover:bg-[#d95f18] disabled:opacity-60"
                    >
                      {submitting ? 'Đang đăng...' : 'Đăng bài'}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}
        </div>
      )}
    </DashboardShell>
  );
}

