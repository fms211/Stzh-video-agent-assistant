type CompositionKey = { isComposing?: boolean; keyCode?: number; nativeEvent?: { isComposing?: boolean; keyCode?: number } };

/** keyCode 229 covers the Windows IME boundary where isComposing can be false. */
export function isCompositionKey(event: CompositionKey, composing = false): boolean {
  const native = event.nativeEvent ?? event;
  return composing || Boolean(native.isComposing) || native.keyCode === 229;
}
