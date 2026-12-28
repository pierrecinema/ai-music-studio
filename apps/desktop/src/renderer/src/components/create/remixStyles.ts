// the styles with their usual tempo; the server writes each one out for the model (club_remix.STYLES)
export const REMIX_STYLES: Array<[string, number]> = [['house', 124], ['tech house', 126], ['deep house', 122], ['afro house', 121], ['progressive house', 124],
  ['techno', 132], ['melodic techno', 124], ['hard techno', 145], ['trance', 138], ['edm', 128], ['drum and bass', 174], ['dubstep', 140], ['uk garage', 132], ['disco', 118],
  ['amapiano', 112], ['reggaeton', 95], ['moombahton', 108], ['hip hop', 92], ['synthwave', 110], ['lofi hip hop', 80]]

/** the prompt with this style in place of another style chosen before; the user's own words stay */
export function withStyle(prompt: string, style: string): string {
  const names = REMIX_STYLES.map(([name]) => name)
  const own = prompt.split(',').map((x) => x.trim()).filter((x) => x && !names.includes(x.toLowerCase()))
  return [style, ...own].join(', ')
}
