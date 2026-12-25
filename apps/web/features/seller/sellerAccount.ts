import { currentAccount } from '@/lib/auth/session';
export const sellerApplicationKey = (email: string) => 'enab:seller:onboarding:' + encodeURIComponent(email);
export function readSellerAccess() {
 const user = currentAccount();
 if (!user) return {status:'guest'} as const;
 const shop = user.shops[0];
 return shop ? {status:'approved',email:user.email,shopId:shop.id,shopName:shop.name} as const : {status:'eligible',email:user.email} as const;
}
