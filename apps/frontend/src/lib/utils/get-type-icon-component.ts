import BuildingOffice from 'svelte-heros-v2/BuildingOffice.svelte';
import Heart from 'svelte-heros-v2/Heart.svelte';
import Home from 'svelte-heros-v2/Home.svelte';
import Users from 'svelte-heros-v2/Users.svelte';

/** Icon for a collective type; `Users` is the fallback for unknown types. */
export function getTypeIconComponent(typeName: string) {
  switch (typeName.toLowerCase()) {
    case 'family':
      return Home;
    case 'company':
      return BuildingOffice;
    case 'club':
      return Users;
    case 'friend group':
      return Heart;
    default:
      return Users;
  }
}
