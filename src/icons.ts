// Inline SVG icons from Material Symbols (outlined, 400). Add a name to ITEM_ICONS to offer it in the icon picker.
// Only the files listed here are bundled.
const files = import.meta.glob('../node_modules/@material-symbols/svg-400/outlined/{redo,today,notifications,checklist,inbox,settings,undo,add,close,delete,cloud_done,cloud_off,sync,sync_problem,home,work,flight,hotel,restaurant,shopping_cart,fitness_center,book,music_note,favorite,star,pets,category,mail,drafts,logout,login,account_circle,folder,folder_open,key,check,arrow_drop_down}.svg', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
// The files carry no fill, which renders black inside shadow roots: make every icon follow the text colour.
const byName = (n: string) => (files[`../node_modules/@material-symbols/svg-400/outlined/${n}.svg`] ?? '').replace('<svg', '<svg fill="currentColor"');

export const ITEM_ICONS = ['home', 'work', 'flight', 'hotel', 'restaurant', 'shopping_cart', 'fitness_center', 'book', 'music_note', 'favorite', 'star', 'pets'] as const;
export const icon = byName;
