import { addressSchema, type AddressInput } from "@enab/shared/account";
import type { Recipient } from "@enab/shared/checkout";
export type SavedDeliveryAddress = {
  id: string;
  recipient: string;
  phone: string;
  city: string;
  detail: string;
  ward?: string | null;
  label?: string | null;
  deliveryNote?: string | null;
  isDefault: boolean;
};
export function recipientFromAddress(a: SavedDeliveryAddress) {
  return {
    name: a.recipient,
    phone: a.phone,
    city: a.city,
    ward: a.ward ?? "",
    address: a.detail,
  };
}
export function matchesSavedAddress(a: SavedDeliveryAddress, r: Recipient) {
  return (
    a.recipient === r.name &&
    a.phone === r.phone &&
    a.city === r.city &&
    (a.ward ?? "") === (r.ward ?? "") &&
    a.detail === r.address
  );
}
export function checkoutAddressPlan(
  addresses: SavedDeliveryAddress[],
  selectedId: string,
  recipient: Recipient,
  save: boolean,
  isDefault: boolean,
): {
  addressId?: string;
  mutation?: { path: string; method: "POST" | "PATCH"; input: AddressInput };
} {
  const selected = addresses.find((a) => a.id === selectedId);
  if (selectedId && !selected)
    throw Error(
      "Địa chỉ đã chọn không còn trong sổ địa chỉ. Vui lòng chọn lại.",
    );
  if (!save)
    return {
      addressId:
        selected && matchesSavedAddress(selected, recipient)
          ? selected.id
          : undefined,
    };
  const input = addressSchema.parse({
    recipient: recipient.name,
    phone: recipient.phone,
    city: recipient.city,
    ward: recipient.ward,
    detail: recipient.address,
    label: selected?.label ?? "",
    deliveryNote: selected?.deliveryNote ?? "",
    isDefault,
  });
  if (
    selected &&
    matchesSavedAddress(selected, recipient) &&
    selected.isDefault === isDefault
  )
    return { addressId: selected.id };
  return {
    mutation: {
      path: "/addresses" + (selected ? "/" + selected.id : ""),
      method: selected ? "PATCH" : "POST",
      input,
    },
  };
}
