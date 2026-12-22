'use client';

import React, { useEffect, useState } from 'react';
import Image from 'next/image';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { AdminPageHeader } from '@/components/admin/AdminPageHeader';
import { adminInputClass, adminLabelClass } from '@/components/admin/formStyles';
import { Checkbox } from '@/components/ui/checkbox';
import { api, normalizeError } from '@/lib/api';
import { asArray } from '@/lib/asArray';
import { ApiFAQEntry, ApiSiteContent } from '@/types/cms';
import { ApiProduct } from '@/types/products';
import { formatEtb } from '@/lib/money';
import { CheckCircle2, AlertCircle, Plus, Trash2 } from 'lucide-react';
import { LoadingSpinner } from '@/components/ui/LoadingSpinner';
import { toast } from '@/lib/toast';

const MAX_NEW_ARRIVALS = 4;

type ContentDraft = {
  specialOccasion: {
    active: boolean;
    title: string;
    subtitle: string;
    imageUrl: string;
  };
  newArrivalProductIds: string[];
};

const emptyDraft = (): ContentDraft => ({
  specialOccasion: {
    active: false,
    title: '',
    subtitle: '',
    imageUrl:
      'https://images.unsplash.com/photo-1584917865442-de89df76afd3?q=80&w=800&auto=format&fit=crop',
  },
  newArrivalProductIds: [],
});

function draftFromServer(contents: ApiSiteContent[] | undefined, productSlugs: Set<string>): ContentDraft {
  const draft = emptyDraft();
  if (!contents?.length) return draft;

  const banner =
    contents.find((c) => c.key === 'special-occasion-banner') ||
    contents.find((c) => c.section === 'special_occasion');
  if (banner) {
    draft.specialOccasion = {
      active: Boolean(banner.is_published ?? banner.data?.active),
      title: banner.title || '',
      subtitle: banner.body || '',
      imageUrl:
        (banner.data?.imageUrl as string) ||
        draft.specialOccasion.imageUrl,
    };
  }

  const arrivals =
    contents.find((c) => c.key === 'new-arrivals') ||
    contents.find((c) => c.section === 'new_arrivals');
  const rawIds = (arrivals?.data?.newArrivalProductIds as string[] | undefined) || [];
  draft.newArrivalProductIds = rawIds.map(String).filter((id) => productSlugs.has(id)).slice(0, MAX_NEW_ARRIVALS);
  return draft;
}

export default function AdminContentPage() {
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState<ContentDraft>(emptyDraft);
  const [hydrated, setHydrated] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [faqDraft, setFaqDraft] = useState({ question: '', answer: '', keywords: '' });

  const { data: serverProducts = [], isFetched: productsFetched } = useQuery<ApiProduct[]>({
    queryKey: ['admin-products'],
    queryFn: async () => asArray<ApiProduct>(await api.get('/products/items/')),
    staleTime: 30 * 1000,
  });

  const { data: serverContent, isFetched: contentFetched } = useQuery<ApiSiteContent[]>({
    queryKey: ['admin-content'],
    queryFn: async () => asArray<ApiSiteContent>(await api.get('/cms/content/')),
    staleTime: 30 * 1000,
  });

  const { data: faqs = [] } = useQuery<ApiFAQEntry[]>({
    queryKey: ['admin-faqs'],
    queryFn: async () => asArray<ApiFAQEntry>(await api.get('/cms/faqs/')),
    staleTime: 30 * 1000,
  });

  const faqSaveMutation = useMutation({
    mutationFn: async () => {
      if (!faqDraft.question.trim() || !faqDraft.answer.trim()) {
        throw new Error('Question and answer are required.');
      }
      return api.post<ApiFAQEntry>('/cms/faqs/', {
        question: faqDraft.question.trim(),
        answer: faqDraft.answer.trim(),
        keywords: faqDraft.keywords.trim(),
        is_active: true,
      });
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['admin-faqs'] });
      setFaqDraft({ question: '', answer: '', keywords: '' });
      setErrorMsg('');
      toast.success('FAQ entry added.', 'Saved');
    },
    onError: (err: unknown) => {
      const msg = normalizeError(err);
      setErrorMsg(msg);
      toast.error(msg, 'Couldn’t add FAQ');
    },
  });

  const faqToggleMutation = useMutation({
    mutationFn: (faq: ApiFAQEntry) =>
      api.patch<ApiFAQEntry>(`/cms/faqs/${faq.id}/`, { is_active: !faq.is_active }),
    onSuccess: (_data, faq) => {
      void queryClient.invalidateQueries({ queryKey: ['admin-faqs'] });
      toast.info(faq.is_active ? 'FAQ disabled.' : 'FAQ enabled.', 'Updated');
    },
    onError: (err: unknown) => {
      const msg = normalizeError(err);
      setErrorMsg(msg);
      toast.error(msg, 'Couldn’t update FAQ');
    },
  });

  const faqDeleteMutation = useMutation({
    mutationFn: (id: number) => api.delete(`/cms/faqs/${id}/`),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['admin-faqs'] });
      toast.success('FAQ entry deleted.', 'Deleted');
    },
    onError: (err: unknown) => {
      const msg = normalizeError(err);
      setErrorMsg(msg);
      toast.error(msg, 'Couldn’t delete FAQ');
    },
  });

  const products = serverProducts.map((p) => ({
    id: p.slug || String(p.id),
    name: p.name,
    price: typeof p.price === 'string' ? parseFloat(p.price) : p.price,
    image:
      p.images?.find((img) => img.is_primary)?.image ||
      p.images?.[0]?.image ||
      '/product-placeholder.jpg',
  }));

  useEffect(() => {
    if (hydrated || !contentFetched || !productsFetched || !serverContent) return;
    const slugSet = new Set(
      serverProducts.map((p) => p.slug || String(p.id)).filter(Boolean)
    );
    setDraft(draftFromServer(serverContent, slugSet));
    setHydrated(true);
  }, [serverContent, serverProducts, contentFetched, productsFetched, hydrated]);

  const toggleArrival = (productId: string) => {
    setDraft((prev) => {
      const exists = prev.newArrivalProductIds.includes(productId);
      if (exists) {
        return {
          ...prev,
          newArrivalProductIds: prev.newArrivalProductIds.filter((id) => id !== productId),
        };
      }
      if (prev.newArrivalProductIds.length >= MAX_NEW_ARRIVALS) return prev;
      return {
        ...prev,
        newArrivalProductIds: [...prev.newArrivalProductIds, productId],
      };
    });
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      const bannerPayload = {
        key: 'special-occasion-banner',
        section: 'special_occasion',
        title: draft.specialOccasion.title,
        body: draft.specialOccasion.subtitle,
        data: {
          active: draft.specialOccasion.active,
          imageUrl: draft.specialOccasion.imageUrl,
        },
        is_published: draft.specialOccasion.active,
      };
      const arrivalsPayload = {
        key: 'new-arrivals',
        section: 'new_arrivals',
        title: 'New Arrivals',
        body: '',
        data: { newArrivalProductIds: draft.newArrivalProductIds },
        is_published: true,
      };

      const existingBanner = serverContent?.find((c) => c.key === 'special-occasion-banner');
      if (existingBanner) {
        await api.patch(`/cms/content/special-occasion-banner/`, bannerPayload);
      } else {
        await api.post(`/cms/content/`, bannerPayload);
      }

      const existingArrivals = serverContent?.find((c) => c.key === 'new-arrivals');
      if (existingArrivals) {
        await api.patch(`/cms/content/new-arrivals/`, arrivalsPayload);
      } else {
        await api.post(`/cms/content/`, arrivalsPayload);
      }
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['admin-content'] });
      void queryClient.invalidateQueries({ queryKey: ['cms-content'] });
      setErrorMsg('');
      setStatusMsg('Homepage content updated successfully!');
      setTimeout(() => setStatusMsg(''), 3000);
      toast.success('Homepage content updated.', 'Saved');
    },
    onError: (err: unknown) => {
      setStatusMsg('');
      const msg = normalizeError(err);
      setErrorMsg(msg);
      toast.error(msg, 'Couldn’t save content');
    },
  });

  const selectedProducts = products.filter((p) => draft.newArrivalProductIds.includes(p.id));

  return (
    <div>
      <AdminPageHeader
        title="Content"
        description="Manage homepage Special Occasion and New Arrivals sections."
        actions={
          <button
            type="button"
            disabled={saveMutation.isPending}
            onClick={() => {
              setErrorMsg('');
              saveMutation.mutate();
            }}
            className="px-6 py-3 rounded-full bg-[#B85D43] text-white text-[10px] uppercase tracking-widest font-bold hover:bg-[#9c4d37] transition-colors flex items-center gap-2 disabled:opacity-50"
          >
            {saveMutation.isPending ? (
              <>
                <LoadingSpinner size="sm" className="text-white" />
                <span>Saving...</span>
              </>
            ) : statusMsg ? (
              <>
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Saved</span>
              </>
            ) : (
              'Save Content'
            )}
          </button>
        }
      />

      {statusMsg && (
        <div className="mb-6 p-4 rounded-2xl bg-[#52796F]/10 border border-[#52796F]/30 text-[#52796F] text-xs font-medium flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{statusMsg}</span>
        </div>
      )}

      {errorMsg && (
        <div className="mb-6 p-4 rounded-2xl bg-red-50 border border-red-200 text-red-700 text-xs font-medium flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      <div className="space-y-8">
        <div className="rounded-[28px] border border-[#EFEBE4] bg-[#FDFBF7] p-6 sm:p-8 space-y-6">
          <div className="flex items-center justify-between gap-3 pb-4 border-b border-[#EFEBE4]">
            <div>
              <p className="font-mono text-xs font-bold tracking-widest uppercase text-[#2C302E]">
                Special Occasion
              </p>
              <p className="text-xs font-medium text-[#2C302E]/50 mt-1">
                Banner under the home hero.
              </p>
            </div>
            <label className="inline-flex items-center gap-2 text-[10px] uppercase tracking-widest font-bold cursor-pointer">
              <Checkbox
                checked={draft.specialOccasion.active}
                onCheckedChange={(checked) =>
                  setDraft({
                    ...draft,
                    specialOccasion: {
                      ...draft.specialOccasion,
                      active: checked === true,
                    },
                  })
                }
                aria-label="Special occasion active"
              />
              Active
            </label>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="space-y-4">
              <div className="space-y-2">
                <label className={adminLabelClass}>Title</label>
                <input
                  className={adminInputClass}
                  value={draft.specialOccasion.title}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      specialOccasion: {
                        ...draft.specialOccasion,
                        title: e.target.value,
                      },
                    })
                  }
                />
              </div>
              <div className="space-y-2">
                <label className={adminLabelClass}>Message</label>
                <textarea
                  className={adminInputClass}
                  rows={3}
                  value={draft.specialOccasion.subtitle}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      specialOccasion: {
                        ...draft.specialOccasion,
                        subtitle: e.target.value,
                      },
                    })
                  }
                />
              </div>
              <div className="space-y-2">
                <label className={adminLabelClass}>Image URL</label>
                <input
                  className={adminInputClass}
                  value={draft.specialOccasion.imageUrl}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      specialOccasion: {
                        ...draft.specialOccasion,
                        imageUrl: e.target.value,
                      },
                    })
                  }
                />
              </div>
            </div>

            <div className="relative rounded-[24px] overflow-hidden border border-[#EFEBE4] min-h-[220px]">
              <Image
                src={draft.specialOccasion.imageUrl}
                alt="Preview"
                fill
                sizes="(max-width: 768px) 100vw, 400px"
                className="object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent" />
              <div className="absolute inset-x-0 bottom-0 p-6 text-white">
                <p className="text-[10px] uppercase tracking-widest font-bold text-[#D4A373] mb-2">
                  Special Occasion
                </p>
                <h3 className="font-serif text-2xl mb-1">{draft.specialOccasion.title}</h3>
                <p className="text-xs font-medium text-white/85 line-clamp-2">
                  {draft.specialOccasion.subtitle}
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="rounded-[28px] border border-[#EFEBE4] bg-[#FDFBF7] p-6 sm:p-8 space-y-6">
          <div className="pb-4 border-b border-[#EFEBE4]">
            <p className="font-mono text-xs font-bold tracking-widest uppercase text-[#2C302E]">
              New Arrivals
            </p>
            <p className="text-xs font-medium text-[#2C302E]/50 mt-1">
              Pick up to {MAX_NEW_ARRIVALS} products to show on the home page (
              {draft.newArrivalProductIds.length}/{MAX_NEW_ARRIVALS}).
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
            {products.map((p) => {
              const selected = draft.newArrivalProductIds.includes(p.id);
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => toggleArrival(p.id)}
                  className={`text-left rounded-2xl border overflow-hidden transition-all ${
                    selected
                      ? 'border-[#B85D43] ring-2 ring-[#B85D43]/30'
                      : 'border-[#EFEBE4] hover:border-[#D4A373]'
                  }`}
                >
                  <div className="relative aspect-[3/4] bg-[#EFEBE4]">
                    <Image src={p.image} alt={p.name} fill sizes="(max-width: 640px) 50vw, 25vw" className="object-cover" />
                  </div>
                  <div className="p-3">
                    <p className="font-serif text-sm font-bold line-clamp-1">{p.name}</p>
                    <p className="font-mono text-xs font-bold text-[#2C302E]/60 mt-1">
                      {formatEtb(p.price)}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>

          {selectedProducts.length > 0 && (
            <div className="pt-4 border-t border-[#EFEBE4]">
              <p className="text-[10px] uppercase tracking-widest font-bold text-[#D4A373] mb-3">
                Preview Selected
              </p>
              <div className="flex flex-wrap gap-2">
                {selectedProducts.map((p) => (
                  <span
                    key={p.id}
                    className="px-3 py-1.5 rounded-full bg-[#EFEBE4] text-xs font-bold"
                  >
                    {p.name}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="rounded-[28px] border border-[#EFEBE4] bg-[#FDFBF7] p-6 sm:p-8 space-y-6">
          <div className="pb-4 border-b border-[#EFEBE4]">
            <p className="font-mono text-xs font-bold tracking-widest uppercase text-[#2C302E]">
              FAQ Assistant
            </p>
            <p className="text-xs font-medium text-[#2C302E]/50 mt-1">
              Entries used by the storefront assistant.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="space-y-2">
              <label className={adminLabelClass}>Question</label>
              <input
                className={adminInputClass}
                value={faqDraft.question}
                onChange={(e) => setFaqDraft({ ...faqDraft, question: e.target.value })}
              />
            </div>
            <div className="space-y-2 lg:col-span-2">
              <label className={adminLabelClass}>Answer</label>
              <input
                className={adminInputClass}
                value={faqDraft.answer}
                onChange={(e) => setFaqDraft({ ...faqDraft, answer: e.target.value })}
              />
            </div>
            <div className="space-y-2 lg:col-span-2">
              <label className={adminLabelClass}>Keywords</label>
              <input
                className={adminInputClass}
                value={faqDraft.keywords}
                onChange={(e) => setFaqDraft({ ...faqDraft, keywords: e.target.value })}
                placeholder="shipping, deposit, custom"
              />
            </div>
            <div className="flex items-end">
              <button
                type="button"
                disabled={faqSaveMutation.isPending}
                onClick={() => faqSaveMutation.mutate()}
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-full bg-[#2C302E] text-white text-[10px] uppercase tracking-widest font-bold disabled:opacity-50"
              >
                {faqSaveMutation.isPending ? (
                  <LoadingSpinner size="sm" className="text-white" />
                ) : (
                  <Plus className="w-3.5 h-3.5" />
                )}
                Add FAQ
              </button>
            </div>
          </div>

          <div className="space-y-3">
            {faqs.map((faq) => (
              <div
                key={faq.id}
                className="rounded-2xl border border-[#EFEBE4] bg-white/50 p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="font-serif font-bold text-[#2C302E]">{faq.question}</p>
                  <p className="text-xs text-[#2C302E]/70 mt-1">{faq.answer}</p>
                  {faq.keywords && (
                    <p className="text-[10px] uppercase tracking-widest font-bold text-[#2C302E]/40 mt-2">
                      {faq.keywords}
                    </p>
                  )}
                </div>
                <div className="flex gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={faqToggleMutation.isPending}
                    onClick={() => faqToggleMutation.mutate(faq)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full text-[10px] uppercase tracking-widest font-bold border border-[#2C302E]/10 disabled:opacity-50"
                  >
                    {faqToggleMutation.isPending && <LoadingSpinner size="sm" />}
                    {faq.is_active ? 'Disable' : 'Enable'}
                  </button>
                  <button
                    type="button"
                    disabled={faqDeleteMutation.isPending}
                    onClick={() => faqDeleteMutation.mutate(faq.id)}
                    className="inline-flex items-center justify-center px-3 py-2 rounded-full text-[10px] uppercase tracking-widest font-bold text-[#B85D43] border border-[#B85D43]/20 disabled:opacity-50"
                  >
                    {faqDeleteMutation.isPending ? (
                      <LoadingSpinner size="sm" />
                    ) : (
                      <Trash2 className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
              </div>
            ))}
            {faqs.length === 0 && (
              <p className="text-xs text-[#2C302E]/50 text-center py-4">No FAQ entries yet.</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
