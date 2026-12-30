/**
 * Background/foreground pair for a collective type's badge and avatar stand-in.
 * The colours are deliberately outside the brand palette: they are categorical
 * data colours, like the relationship categories.
 */
export function getTypeBadgeColor(typeName: string) {
  switch (typeName.toLowerCase()) {
    case 'family':
      return 'bg-rose-100 text-rose-800';
    case 'company':
      return 'bg-blue-100 text-blue-800';
    case 'club':
      return 'bg-green-100 text-green-800';
    case 'friend group':
      return 'bg-purple-100 text-purple-800';
    default:
      return 'bg-gray-100 text-gray-800';
  }
}
