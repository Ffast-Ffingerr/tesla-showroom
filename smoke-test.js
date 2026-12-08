const BASE = process.env.SMOKE_URL || 'http://localhost:3000';

async function main() {
  const csrfRes = await fetch(`${BASE}/api/csrf-token`);
  if (!csrfRes.ok) throw new Error('CSRF endpoint failed');
  const vehiclesRes = await fetch(`${BASE}/api/vehicles`);
  const { vehicles } = await vehiclesRes.json();
  if (!Array.isArray(vehicles) || vehicles.length === 0) throw new Error('No seeded vehicles found');
  const accRes = await fetch(`${BASE}/api/accessories`);
  const { accessories } = await accRes.json();
  if (!Array.isArray(accessories) || accessories.length === 0) throw new Error('No seeded accessories found');
  console.log(`Smoke check passed: ${vehicles.length} vehicles, ${accessories.length} accessories.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
