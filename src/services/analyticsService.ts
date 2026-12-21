import { dbService } from './dbService.ts';
import { AnalyticsEvent } from '../types/index.ts';

const safeTrack = (payload: Omit<AnalyticsEvent, 'id' | 'timestamp'>) => {
  dbService.logAnalyticsEvent(payload).catch((error) => {
    console.error(`Unable to record analytics event "${payload.eventType}":`, error);
  });
};

export const analyticsService = {
  trackPageView(path: string, param?: string) {
    safeTrack({
      eventType: 'page_view',
      path: param ? `/${path}/${param}` : `/${path}`,
      label: path
    });
  },

  trackProductView(slug: string, name: string) {
    safeTrack({
      eventType: 'product_view',
      path: `/product/${slug}`,
      label: name
    });
  },

  trackPartnerVisit(slug: string, partnerName: string, source?: string) {
    safeTrack({
      eventType: 'partner_visit',
      path: `/partner/${slug}`,
      partnerSlug: slug,
      label: source ? `${partnerName} (${source})` : partnerName
    });
  },

  trackAddToCart(productName: string, value: number, partnerSlug?: string) {
    safeTrack({
      eventType: 'add_to_cart',
      path: window.location.pathname || '/shop',
      label: productName,
      partnerSlug,
      value
    });
  },

  trackOrderRequestSubmitted(orderNumber: string, value: number, partnerSlug?: string) {
    safeTrack({
      eventType: 'order_request_submitted',
      path: '/customer-portal',
      label: orderNumber,
      partnerSlug,
      value
    });
  },

  async getSummary() {
    const events = await dbService.getAnalyticsEvents();
    const pageViews = events.filter(e => e.eventType === 'page_view').length;
    const productViews = events.filter(e => e.eventType === 'product_view').length;
    const partnerVisits = events.filter(e => e.eventType === 'partner_visit').length;
    const addToCarts = events.filter(e => e.eventType === 'add_to_cart').length;
    const orderRequests = events.filter(
      (event) => event.eventType === 'order_request_submitted' || event.eventType === 'checkout_completed'
    ).length;
    return {
      totalEvents: events.length,
      pageViews,
      productViews,
      partnerVisits,
      addToCarts,
      orderRequests,
      recentEvents: events.slice(0, 12)
    };
  }
};

export default analyticsService;
