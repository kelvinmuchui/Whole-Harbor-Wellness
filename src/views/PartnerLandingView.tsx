import React, { useState, useEffect } from 'react';
import { dbService } from '../services/dbService.ts';
import { analyticsService } from '../services/analyticsService.ts';
import { Partner, Product, WellnessProgram } from '../types/index.ts';
import { useCart } from '../context/CartContext.tsx';
import { isSafeMediaOrLinkUrl } from '../lib/mediaUtils.ts';

interface PartnerLandingViewProps {
  slug: string;
  navigate: (path: string, param?: string) => void;
}

export const PartnerLandingView: React.FC<PartnerLandingViewProps> = ({ slug, navigate }) => {
  const [partner, setPartner] = useState<Partner | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [programs, setPrograms] = useState<WellnessProgram[]>([]);
  const [loading, setLoading] = useState(true);

  const { setReferral, addToCart, setIsOpen, activeReferral } = useCart();

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      try {
        const found = await dbService.getPartnerBySlug(slug);
        if (!active) return;
        if (found) {
          setPartner(found);
          // Set referral tracking attribution
          setReferral({
            partnerId: found.id,
            partnerSlug: found.slug,
            partnerName: found.name,
            discountRate: found.memberDiscountRate || 0.15,
            commissionRate: found.commissionRate || 0.25,
            timestamp: Date.now()
          });

          // Track partner referral page visit
          analyticsService.trackPartnerVisit(found.slug, found.name);

          // Load featured items scoped by explicit featuredProducts first, then preferredCategories
          const [allProds, allProgs] = await Promise.all([
            dbService.getProducts(),
            dbService.getPrograms()
          ]);
          if (!active) return;
          const activeProds = allProds.filter(
            (p) => !['DISABLED', 'DRAFT', 'ARCHIVED'].includes(p.status)
          );
          const featuredIds = found.featuredProducts || [];
          const explicitlyFeatured =
            featuredIds.length > 0
              ? activeProds.filter((p) => featuredIds.includes(p.id))
              : [];
          const preferredCats = found.preferredCategories || [];
          const categoryMatched =
            preferredCats.length > 0
              ? activeProds.filter((p) => preferredCats.includes(p.category))
              : [];
          const chosen =
            explicitlyFeatured.length > 0
              ? explicitlyFeatured
              : categoryMatched.length > 0
              ? categoryMatched
              : activeProds;
          setProducts(chosen.slice(0, 8));
          setPrograms(allProgs.filter((p) => p.status === 'ACTIVE').slice(0, 2));
        } else {
          setPartner(null);
        }
      } catch (err) {
        console.error('Failed to load partner page', err);
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [slug]);

  useEffect(() => {
    let active = true;
    const refreshCatalog = async () => {
      try {
        const [latestPartner, allProducts, allPrograms] = await Promise.all([
          dbService.getPartnerBySlug(slug),
          dbService.getProducts(),
          dbService.getPrograms()
        ]);
        if (!active) return;
        const currentPartner = latestPartner || partner;
        if (latestPartner) {
          setPartner(latestPartner);
        }
        if (!currentPartner) return;
        const activeProducts = allProducts.filter(
          (product) => !['DISABLED', 'DRAFT', 'ARCHIVED'].includes(product.status)
        );
        const featuredIds = currentPartner.featuredProducts || [];
        const explicitlyFeatured =
          featuredIds.length > 0
            ? activeProducts.filter((product) => featuredIds.includes(product.id))
            : [];
        const preferredCategories = currentPartner.preferredCategories || [];
        const matchingProducts =
          preferredCategories.length > 0
            ? activeProducts.filter((product) => preferredCategories.includes(product.category))
            : [];
        const chosen =
          explicitlyFeatured.length > 0
            ? explicitlyFeatured
            : matchingProducts.length > 0
            ? matchingProducts
            : activeProducts;
        setProducts(chosen.slice(0, 8));
        setPrograms(allPrograms.filter((p) => p.status === 'ACTIVE').slice(0, 2));
      } catch (error) {
        console.error('Failed to refresh partner storefront catalog', error);
      }
    };
    const unsubscribe = dbService.subscribeToCollections(
      ['partners', 'products', 'wellness_programs'],
      () => {
        void refreshCatalog();
      }
    );
    return () => {
      active = false;
      unsubscribe();
    };
  }, [slug, partner?.id]);

  if (loading) {
    return (
      <div className="py-24 text-center text-[#5a6b7c] space-y-3">
        <span className="w-8 h-8 border-2 border-[#c5a059] border-t-transparent rounded-full animate-spin inline-block"></span>
        <p className="text-xs">Loading partner ecosystem...</p>
      </div>
    );
  }

  if (!partner) {
    return (
      <div className="max-w-4xl mx-auto py-20 px-4 text-center">
        <h2 className="font-serif text-2xl font-bold text-[#0c2340] mb-4">Partner Storefront Not Found</h2>
        <p className="text-xs text-[#5a6b7c] mb-6">The partner link "/partner/{slug}" could not be verified.</p>
        <button
          onClick={() => navigate('partners')}
          className="px-6 py-2.5 rounded-xl bg-[#c5a059] text-white text-xs font-semibold cursor-pointer"
        >
          View Partner Network
        </button>
      </div>
    );
  }

  if (partner.landingPageVisible === false) {
    return (
      <div className="max-w-3xl mx-auto py-20 px-4">
        <div className="bg-[#fffdfb] border border-[#dfd7c7] rounded-3xl p-10 text-center space-y-4 shadow-xs">
          <span className="material-symbols-outlined text-[40px] text-[#c5a059]">visibility_off</span>
          <h2 className="font-serif text-2xl font-bold text-[#0c2340]">
            Partner Storefront Temporarily Unavailable
          </h2>
          <p className="text-xs text-[#5a6b7c] max-w-md mx-auto">
            The partner page for {partner.name} is currently paused. You can still browse the full Whole Harbor Wellness formulation catalog.
          </p>
          <div className="pt-2 flex flex-wrap justify-center gap-3">
            <button
              onClick={() => navigate('shop')}
              className="px-6 py-2.5 rounded-xl bg-[#0c2340] text-white text-xs font-semibold hover:bg-[#c5a059] transition-colors cursor-pointer"
            >
              Browse Full Catalog
            </button>
            <button
              onClick={() => navigate('partners')}
              className="px-5 py-2.5 rounded-xl border border-[#dfd7c7] text-[#0c2340] text-xs font-semibold hover:bg-[#f6f4ee] cursor-pointer"
            >
              View Partner Network
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-16 pb-20">
      
      {/* 1. Co-Branded Hero Section */}
      <section className="bg-gradient-to-b from-[#f6f4ee] to-[#fffdfb] border-b border-[#dfd7c7] pt-12 pb-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          
          {/* VIP Referral Active Callout */}
          <div className="mb-8 inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#c5a059] text-[#fffdfb] text-xs font-semibold shadow-xs">
            <span className="material-symbols-outlined text-[18px]">verified</span>
            <span>
              Exclusive Member Privilege: <strong>{(partner.memberDiscountRate * 100).toFixed(0)}% Off</strong> all formulations automatically applied.
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            
            <div className="lg:col-span-8 space-y-4">
              <div className="flex items-center gap-3">
                <div className="w-16 h-16 rounded-2xl bg-white border border-[#dfd7c7] flex items-center justify-center text-[#c5a059] shadow-xs overflow-hidden p-1.5 shrink-0">
                  {partner.logoUrl ? (
                    <img
                      src={partner.logoUrl}
                      alt={`${partner.name} Logo`}
                      className="w-full h-full object-contain rounded-xl"
                    />
                  ) : (
                    <span className="material-symbols-outlined text-[32px]">fitness_center</span>
                  )}
                </div>
                <div>
                  <span className="text-xs font-mono font-bold text-[#5a6b7c] uppercase tracking-wider block">
                    Official Clinical Partner • {partner.partnerId}
                  </span>
                  <h1 className="font-serif text-3xl sm:text-5xl text-[#0c2340] font-bold">
                    {partner.name}
                  </h1>
                  {partner.landingPageHeadline && (
                    <p className="font-serif text-lg text-[#c5a059] font-semibold mt-1">
                      {partner.landingPageHeadline}
                    </p>
                  )}
                </div>
              </div>

              <p className="text-sm text-[#5a6b7c] max-w-2xl leading-relaxed pt-2">
                {partner.description}
              </p>

              {partner.preferredCategories && partner.preferredCategories.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  <span className="text-[10px] uppercase font-bold tracking-wider text-[#5a6b7c] mr-1">
                    Featured Specialties:
                  </span>
                  {partner.preferredCategories.map((cat) => (
                    <span
                      key={cat}
                      className="px-2.5 py-0.5 rounded-lg bg-white border border-[#dfd7c7] text-[11px] font-semibold text-[#0c2340] capitalize"
                    >
                      {cat}
                    </span>
                  ))}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-4 pt-3 text-xs text-[#5a6b7c]">
                <span className="flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-[16px] text-[#c5a059]">category</span>
                  <span>{partner.category}</span>
                </span>
                {partner.address && (
                  <span className="flex items-center gap-1.5">
                    <span className="material-symbols-outlined text-[16px] text-[#c5a059]">location_on</span>
                    <span>{partner.address}</span>
                  </span>
                )}
                {partner.website && isSafeMediaOrLinkUrl(partner.website) && (
                  <a
                    href={partner.website}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-1.5 text-[#c5a059] hover:underline"
                  >
                    <span className="material-symbols-outlined text-[16px]">language</span>
                    <span>Visit Partner Website</span>
                  </a>
                )}
              </div>
            </div>

            {/* Quality Seal Box */}
            <div className="lg:col-span-4 bg-white p-6 rounded-3xl border border-[#dfd7c7] shadow-sm space-y-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#c5a059]/10 text-[#c5a059] flex items-center justify-center">
                  <span className="material-symbols-outlined text-[22px]">shield_with_heart</span>
                </div>
                <div>
                  <h4 className="font-serif font-bold text-sm text-[#0c2340]">
                    Prescribed Quality Guarantee
                  </h4>
                  <p className="text-[11px] text-[#5a6b7c]">Dispatched via Whole Harbor Central Lab</p>
                </div>
              </div>
              <ul className="text-xs text-[#5a6b7c] space-y-2 border-t border-[#dfd7c7]/50 pt-3">
                <li className="flex items-center gap-2">
                  <span className="material-symbols-outlined text-[16px] text-[#c5a059]">check</span>
                  <span>Cold-Chain Insulated Shipping</span>
                </li>
                <li className="flex items-center gap-2">
                  <span className="material-symbols-outlined text-[16px] text-[#c5a059]">check</span>
                  <span>&gt;99.2% Certified HPLC Purity</span>
                </li>
                <li className="flex items-center gap-2">
                  <span className="material-symbols-outlined text-[16px] text-[#c5a059]">check</span>
                  <span>Direct Clinic Coordination</span>
                </li>
              </ul>
            </div>

          </div>
        </div>
      </section>

      {/* 2. Curated Recommended Products */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        <div>
          <span className="text-xs uppercase font-bold tracking-widest text-[#5a6b7c]">
            Formulations Recommended By {partner.name}
          </span>
          <h2 className="font-serif text-3xl text-[#0c2340] font-bold mt-1">
            Curated Member Protocols
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {products.map((prod) => (
            <div
              key={prod.id}
              className="bg-white rounded-2xl border border-[#dfd7c7] overflow-hidden shadow-xs hover:shadow-lg transition-all flex flex-col justify-between"
            >
              <div 
                className="relative h-52 bg-[#f6f4ee] cursor-pointer"
                onClick={() => navigate('product-detail', prod.slug)}
              >
                <img
                  src={prod.imageUrl}
                  alt={prod.name}
                  loading="lazy"
                  className="w-full h-full object-cover"
                />
                <div className="absolute top-2 left-2 px-2 py-0.5 rounded bg-[#c5a059] text-white text-[10px] font-bold uppercase">
                  {(partner.memberDiscountRate * 100).toFixed(0)}% VIP Discount
                </div>
              </div>

              <div className="p-5 flex-1 flex flex-col justify-between">
                <div>
                  <h3
                    onClick={() => navigate('product-detail', prod.slug)}
                    className="font-serif text-base font-semibold text-[#0c2340] hover:text-[#c5a059] cursor-pointer"
                  >
                    {prod.name}
                  </h3>
                  <p className="text-xs text-[#5a6b7c] line-clamp-2 mt-1">
                    {prod.shortDescription}
                  </p>
                </div>

                <div className="pt-4 mt-4 border-t border-[#dfd7c7]/40 flex items-center justify-between">
                  <div>
                    <span className="text-[10px] text-[#5a6b7c] line-through block">
                      ${prod.price.toFixed(2)}
                    </span>
                    <span className="font-serif text-base font-bold text-[#c5a059]">
                      ${(prod.price * (1 - partner.memberDiscountRate)).toFixed(2)}
                    </span>
                  </div>
                  <button
                    type="button"
                    disabled={!prod.strengths?.[0]}
                    onClick={() => {
                      const firstStrength = prod.strengths?.[0];
                      if (!firstStrength) return;
                      addToCart(prod, firstStrength, 1);
                      setIsOpen(true);
                    }}
                    className="px-3.5 py-2 rounded-xl bg-[#c5a059] text-white text-xs font-semibold hover:bg-[#0c2340] disabled:opacity-50 cursor-pointer"
                  >
                    Add
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 3. Partner Programs */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        <div>
          <span className="text-xs uppercase font-bold tracking-widest text-[#5a6b7c]">
            Supervised Tracks
          </span>
          <h2 className="font-serif text-3xl text-[#0c2340] font-bold mt-1">
            Supervised Practice Programs
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          {programs.map((prog) => (
            <div
              key={prog.id}
              className="bg-[#f6f4ee] border border-[#dfd7c7] rounded-3xl p-6 flex flex-col justify-between"
            >
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider px-3 py-1 rounded-full bg-[#c5a059] text-white">
                  {prog.tag}
                </span>
                <h3 className="font-serif text-xl font-bold text-[#0c2340] mt-3">
                  {prog.name}
                </h3>
                <p className="text-xs text-[#5a6b7c] mt-1">
                  {prog.shortDescription}
                </p>
              </div>
              <div className="pt-6 mt-6 border-t border-[#dfd7c7] flex items-center justify-between">
                <span className="font-serif text-xl font-bold text-[#0c2340]">
                  ${prog.priceMonthly}/mo
                </span>
                <button
                  onClick={() => navigate('wellness-programs')}
                  className="px-4 py-2 rounded-xl bg-[#c5a059] text-white text-xs font-semibold cursor-pointer"
                >
                  View Details
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 4. Partner CTA Banner */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="bg-[#c5a059] text-[#fffdfb] rounded-3xl p-8 text-center space-y-4">
          <h3 className="font-serif text-2xl font-bold">Questions Regarding Your Protocol?</h3>
          <p className="text-xs text-[#dfd7c7] max-w-md mx-auto">
            Contact your team at {partner.name} or reach out to Whole Harbor client support.
          </p>
          <button
            onClick={() => navigate('shop')}
            className="px-6 py-3 rounded-xl bg-white text-[#c5a059] text-xs font-semibold uppercase tracking-wider hover:bg-[#fffdfb] cursor-pointer"
          >
            Explore Full Catalog
          </button>
        </div>
      </section>

    </div>
  );
};
