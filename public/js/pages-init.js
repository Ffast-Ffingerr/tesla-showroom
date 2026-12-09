(() => {
  const initializers = {
    '/compare.html': 'initCompare',
    '/used-inventory.html': 'initUsedInventory',
    '/vehicle-details.html': 'initVehicleDetails',
    '/accessory-details.html': 'initAccessoryDetails'
  };

  const method = initializers[window.location.pathname];
  if (!method || !window.ShowroomPages || typeof window.ShowroomPages[method] !== 'function') {
    return;
  }

  window.ShowroomPages[method]('mount').catch((error) => {
    console.error('Page initialization failed:', error);
    const mount = document.getElementById('mount');
    if (mount) mount.textContent = 'Unable to load this page. Please refresh and try again.';
  });
})();
