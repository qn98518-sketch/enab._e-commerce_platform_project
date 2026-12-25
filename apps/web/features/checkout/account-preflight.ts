type Recipient = { name: string; phone: string; city: string; address: string };
type Account = {
  profile: { id: string };
  availablePayments: string[];
  addresses: {
    id: string;
    recipient: string;
    phone: string;
    city: string;
    detail: string;
  }[];
};
export function checkoutAccountIssue(
  snapshot: Account,
  actor: string,
  addressId: string,
  recipient: Recipient,
  payment: string,
) {
  if (snapshot.profile.id !== actor)
    return {
      kind: "account" as const,
      message: "Tài khoản đã thay đổi. Vui lòng kiểm tra lại đơn hàng.",
    };
  if (!snapshot.availablePayments.includes(payment))
    return {
      kind: "payment" as const,
      message: "Phương thức thanh toán không còn khả dụng. Vui lòng chọn lại.",
    };
  if (addressId) {
    const address = snapshot.addresses.find((a) => a.id === addressId);
    if (!address)
      return {
        kind: "address" as const,
        message:
          "Địa chỉ đã chọn đã bị xóa. Vui lòng chọn hoặc nhập lại địa chỉ.",
      };
    if (
      address.recipient !== recipient.name ||
      address.phone !== recipient.phone ||
      address.city !== recipient.city ||
      address.detail !== recipient.address
    )
      return {
        kind: "address" as const,
        message:
          "Địa chỉ đã thay đổi. Vui lòng chọn lại địa chỉ và kiểm tra thông tin nhận hàng.",
      };
  }
  return null;
}
