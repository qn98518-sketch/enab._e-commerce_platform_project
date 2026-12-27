// Used by both the queue total and submission list. $1 is the authenticated reviewer.
export const listingReviewScope = `s.owner_id<>$1 AND l.created_by IS DISTINCT FROM $1 AND l.updated_by IS DISTINCT FROM $1 AND l.status='submitted'
  AND NOT EXISTS(SELECT FROM enab.shop_role sr WHERE sr.shop_id=p.shop_id AND sr.user_id=$1 AND sr.revoked_at IS NULL AND (sr.expires_at IS NULL OR sr.expires_at>clock_timestamp()))
  AND NOT EXISTS(SELECT FROM enab.draft_grant dg JOIN enab.listing dl ON dl.id=dg.listing_id WHERE dl.product_id=p.id AND dg.helper_id=$1 AND dg.accepted_at IS NOT NULL)`;
