'use client';

import React, { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  adminCardClass,
  adminInputClass,
  adminLabelClass,
  adminPrimaryButtonClass,
  adminSecondaryButtonClass,
} from '@/components/admin/formStyles';
import { LoadingSpinner } from '@/components/ui/LoadingSpinner';
import { api, normalizeError } from '@/lib/api';
import { toast } from '@/lib/toast';
import type { ApiCategory } from '@/types/products';

interface CategoryFormProps {
  /** Existing category to edit; omit to create. */
  category?: ApiCategory;
  onDone: () => void;
}

export const CategoryForm: React.FC<CategoryFormProps> = ({ category, onDone }) => {
  const queryClient = useQueryClient();
  const [name, setName] = useState(category?.name ?? '');
  const [description, setDescription] = useState(category?.description ?? '');
  const [error, setError] = useState('');

  const save = useMutation({
    mutationFn: () => {
      const payload = { name: name.trim(), description: description.trim() };
      return category
        ? api.patch<ApiCategory>(`/products/categories/${category.slug}/`, payload)
        : api.post<ApiCategory>('/products/categories/', payload);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['admin-categories'] });
      void queryClient.invalidateQueries({ queryKey: ['admin-category'] });
      void queryClient.invalidateQueries({ queryKey: ['categories'] });
      void queryClient.invalidateQueries({ queryKey: ['admin-products'] });
      void queryClient.invalidateQueries({ queryKey: ['products'] });
      toast.success(category ? 'Category updated.' : 'Category created.', 'Saved');
      onDone();
    },
    onError: (err) => {
      const msg = normalizeError(err);
      setError(msg);
      toast.error(msg, 'Couldn’t save category');
    },
  });

  return (
    <form
      className={`max-w-xl space-y-5 ${adminCardClass}`}
      onSubmit={(e) => {
        e.preventDefault();
        setError('');
        save.mutate();
      }}
    >
      {error && (
        <div className="rounded-2xl bg-[#B85D43]/10 border border-[#B85D43]/20 px-4 py-3 text-xs font-bold text-[#B85D43]">
          {error}
        </div>
      )}
      <div className="space-y-2">
        <label className={adminLabelClass} htmlFor="category-name">
          Category name
        </label>
        <input
          id="category-name"
          className={adminInputClass}
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
        />
      </div>
      <div className="space-y-2">
        <label className={adminLabelClass} htmlFor="category-description">
          Description
        </label>
        <textarea
          id="category-description"
          rows={3}
          className={adminInputClass}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Optional"
        />
      </div>
      <div className="flex flex-wrap gap-2 pt-2">
        <button type="submit" disabled={save.isPending || !name.trim()} className={adminPrimaryButtonClass}>
          {save.isPending ? (
            <>
              <LoadingSpinner size="sm" className="text-white" />
              Saving…
            </>
          ) : category ? (
            'Save Changes'
          ) : (
            'Create Category'
          )}
        </button>
        <button type="button" onClick={onDone} className={adminSecondaryButtonClass}>
          Cancel
        </button>
      </div>
    </form>
  );
};
