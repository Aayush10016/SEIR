import type { ComponentType, DependencyKind } from '@/types'

/** Raw ShopApp facts. Everything else (counts, evidence, impact, risk) is derived from these. */

export interface ComponentSeed {
  id: string
  name: string
  type: ComponentType
  packageName: string
  lastModifiedDaysAgo: number
  commits90d: number
  contributors: number
  /** Possible references from outside the code base that static analysis cannot verify. */
  externalRefs: string[]
}

export const seeds: ComponentSeed[] = [
  {
    id: 'payment-controller', name: 'PaymentController', type: 'CONTROLLER', packageName: 'com.shop.payment.web',
    lastModifiedDaysAgo: 3, commits90d: 11, contributors: 4,
    externalRefs: ['POST /api/payments is published in openapi.yaml and may be called by the mobile app.'],
  },
  {
    id: 'payment-service', name: 'PaymentService', type: 'SERVICE', packageName: 'com.shop.payment',
    lastModifiedDaysAgo: 5, commits90d: 14, contributors: 4, externalRefs: [],
  },
  {
    id: 'legacy-payment-service', name: 'LegacyPaymentService', type: 'SERVICE', packageName: 'com.shop.payment.legacy',
    lastModifiedDaysAgo: 18, commits90d: 2, contributors: 1,
    externalRefs: ['docs/integrations.md lists a partner webhook that may call the legacy settlement method.'],
  },
  {
    id: 'order-service', name: 'OrderService', type: 'SERVICE', packageName: 'com.shop.order',
    lastModifiedDaysAgo: 9, commits90d: 8, contributors: 3, externalRefs: [],
  },
  {
    id: 'checkout-service', name: 'CheckoutService', type: 'SERVICE', packageName: 'com.shop.checkout',
    lastModifiedDaysAgo: 21, commits90d: 4, contributors: 2, externalRefs: [],
  },
  {
    id: 'invoice-service', name: 'InvoiceService', type: 'SERVICE', packageName: 'com.shop.invoice',
    lastModifiedDaysAgo: 40, commits90d: 3, contributors: 2, externalRefs: [],
  },
  {
    id: 'billing-job', name: 'BillingJob', type: 'JOB', packageName: 'com.shop.billing',
    lastModifiedDaysAgo: 62, commits90d: 1, contributors: 1,
    externalRefs: ['Started by the cron schedule in billing-job.properties, not by another component.'],
  },
  {
    id: 'user-controller', name: 'UserController', type: 'CONTROLLER', packageName: 'com.shop.user.web',
    lastModifiedDaysAgo: 28, commits90d: 2, contributors: 2, externalRefs: [],
  },
]

export interface EdgeSeed {
  sourceId: string
  targetId: string
  kind: DependencyKind
  location?: string
}

/** `sourceId` depends on `targetId`. The single source of truth for every relationship count. */
export const edges: EdgeSeed[] = [
  { sourceId: 'payment-controller', targetId: 'payment-service', kind: 'INJECTS' },
  { sourceId: 'payment-service', targetId: 'legacy-payment-service', kind: 'CALLS' },
  { sourceId: 'payment-service', targetId: 'order-service', kind: 'CALLS' },
  { sourceId: 'payment-service', targetId: 'invoice-service', kind: 'CALLS' },
  { sourceId: 'order-service', targetId: 'legacy-payment-service', kind: 'CALLS' },
  { sourceId: 'invoice-service', targetId: 'legacy-payment-service', kind: 'CONFIG_REFERENCE', location: 'application.yml: invoice.processor.class' },
  { sourceId: 'checkout-service', targetId: 'order-service', kind: 'CALLS' },
  { sourceId: 'checkout-service', targetId: 'payment-service', kind: 'CONFIG_REFERENCE', location: 'application.yml: checkout.payment.provider' },
  { sourceId: 'billing-job', targetId: 'invoice-service', kind: 'CALLS' },
  { sourceId: 'billing-job', targetId: 'legacy-payment-service', kind: 'CONFIG_REFERENCE', location: 'billing-job.properties: billing.processor' },
  { sourceId: 'user-controller', targetId: 'order-service', kind: 'CALLS' },
]
