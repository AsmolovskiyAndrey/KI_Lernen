/** `mr-mime` -> `Mr Mime` */
export function formatName(name: string) {
  return name
    .split('-')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ')
}

/** `25` -> `#025` */
export function formatNumber(id: number) {
  return `#${String(id).padStart(3, '0')}`
}
