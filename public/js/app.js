/* Shared storefront bootstrap. Page-specific interactions live in each page. */
(() => {
  'use strict';
  document.documentElement.classList.add('showroom-ready');
  const mount = document.getElementById('sr-promo-mount');
  if (mount && !mount.hasChildNodes()) {
    mount.innerHTML = '<div class="sr-promo-banner">Explore the electric lineup · Shop vehicles and accessories</div>';
  }
})();
