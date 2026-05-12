import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface TenantState {
  // Last picked tenant slug — survives reloads so refresh-on-page does not
  // bounce the user back to the tenant picker.
  preferredSlug: string | null;
  setPreferredSlug: (slug: string | null) => void;
}

export const useTenantStore = create<TenantState>()(
  persist(
    (set) => ({
      preferredSlug: null,
      setPreferredSlug: (slug) => set({ preferredSlug: slug }),
    }),
    { name: 'mdm-tenant' },
  ),
);
