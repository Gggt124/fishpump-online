export type Authority = 'TENANT_ADMIN' | 'CUSTOMER_USER' | 'SYS_ADMIN'

export interface TbUser {
  id: string
  email: string
  authority: Authority
  /** null for tenant admins (ThingsBoard gives them the null customer id) */
  customerId: string | null
  firstName: string | null
  phone?: string | null
  /** the tenant the user belongs to; '' when ThingsBoard did not say */
  tenantId: string
  /** additionalInfo.fishpump_role of the user (spec 6.1); null when unset */
  fishpumpRole: 'owner' | 'technician' | 'family' | null
}

export const JWT_KEY = 'fp.jwt'
export const REFRESH_KEY = 'fp.refresh'
/** ThingsBoard's id for "no customer" */
export const NULL_ID = '13814000-1dd2-11b2-8080-808080808080'
