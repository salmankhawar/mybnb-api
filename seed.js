// Demo data for the live portfolio deployment.
// Runs once on startup: removes the early test listings and, if the demo host
// has no listings yet, creates a set of sample stays so the site never looks empty.
const bcrypt = require('bcrypt')
const Users = require('./models/users')
const Houses = require('./models/houses')
const Reviews = require('./models/reviews')

// Test listings created while the app was being built ("abc", "afaf", ...)
const TEST_LISTING_IDS = [
  '645e0ae384eb8c4654cb0a85',
  '645e042a35945e09b094f6c7',
  '645e0490ffdd5b4aeca3e747',
  '645e050384eb8c4654cb0a7b',
  '645e056184eb8c4654cb0a7d',
  '645e05e684eb8c4654cb0a7f',
  '645e05f484eb8c4654cb0a81',
  '645e060884eb8c4654cb0a83',
  '645e0e5a84eb8c4654cb0a88',
  '645e0eb684eb8c4654cb0a8a',
  '645e02be44111968b02e2c96',
]

const img = (id) =>
  `https://images.unsplash.com/photo-${id}?w=1000&q=70&auto=format&fit=crop`

const DEMO_HOUSES = [
  {
    title: 'Beachfront Villa with Private Pool',
    location: 'Koh Samui',
    rooms: 4,
    price: 320,
    description:
      'A bright four-bedroom villa a few steps from the sand. Private infinity pool, open-plan living room, fully equipped kitchen and a shaded terrace for sunset dinners.',
    photos: ['1613490493576-7fde63acd811', '1600596542815-ffad4c1539a9', '1505691938895-1758d7feb511', '1484154218962-a197022b5858'],
  },
  {
    title: 'Jungle Bungalow near Thong Nai Pan',
    location: 'Koh Phangan',
    rooms: 1,
    price: 65,
    description:
      'A quiet wooden bungalow surrounded by palms. Air-conditioned bedroom, outdoor rain shower and a hammock on the balcony. Ten minutes by scooter to the beach.',
    photos: ['1520250497591-112f2f40a3f4', '1505693416388-ac5ce068fe85', '1522708323590-d24dbb6b0267'],
  },
  {
    title: 'Modern Family House with Garden',
    location: 'Bali',
    rooms: 3,
    price: 180,
    description:
      'Contemporary three-bedroom home in Canggu with a lawn, pool and dedicated workspace. Walking distance to cafes, surf schools and the weekend market.',
    photos: ['1512917774080-9991f1c4c750', '1600585154340-be6161a56a0c', '1586023492125-27b2c045efd7', '1493809842364-78817add7ffb'],
  },
  {
    title: 'Resort Suite with Ocean View',
    location: 'Koh Samui',
    rooms: 2,
    price: 210,
    description:
      'A two-room suite inside a small boutique resort. Shared lagoon pool, daily breakfast, and a balcony facing the Gulf of Thailand.',
    photos: ['1571896349842-33c89424de2d', '1566073771259-6a8506099945', '1582719478250-c89cae4dc85b'],
  },
  {
    title: 'Cosy City Apartment',
    location: 'Bali',
    rooms: 1,
    price: 48,
    description:
      'Compact one-bedroom apartment in Seminyak with fast Wi-Fi, a kitchenette and a rooftop pool. Ideal for remote workers on a longer stay.',
    photos: ['1502672260266-1c1ef2d93688', '1560448204-e02f11c3d0e2', '1540541338287-41700207dee6'],
  },
  {
    title: 'Hillside Pool House',
    location: 'Koh Phangan',
    rooms: 3,
    price: 240,
    description:
      'Three bedrooms on the hill above Haad Rin with panoramic sea views, a saltwater pool and a large outdoor kitchen for groups.',
    photos: ['1499793983690-e29da59ef1c2', '1600607687939-ce8a6c25118c', '1602343168117-bb8ffe3e2e9f'],
  },
]

const DEMO_REVIEWS = [
  { rating: 1, description: 'Exactly like the photos. Spotless, and the host replied within minutes.' },
  { rating: 1, description: 'Great location and a very comfortable bed. Would stay again.' },
  { rating: -1, description: 'Lovely place, but the road up is steep without a scooter.' },
]

module.exports = async function seedDemoData() {
  if (process.env.SEED_DEMO === 'false') return
  try {
    const removed = await Houses.deleteMany({ _id: { $in: TEST_LISTING_IDS } })
    if (removed.deletedCount) {
      await Reviews.deleteMany({ house: { $in: TEST_LISTING_IDS } })
      console.log(`Removed ${removed.deletedCount} test listings`)
    }

    // One-off cleanup of a review left behind by a smoke test on 22/12/2026
    const stray = await Reviews.deleteMany({
      description: 'Test review: lovely stay, checked on phone.',
    })
    if (stray.deletedCount) console.log(`Removed ${stray.deletedCount} test review(s)`)

    const email = process.env.DEMO_EMAIL || 'demo@mybnb.app'
    let host = await Users.findOne({ email })
    if (!host) {
      host = await Users.create({
        name: 'Maya (Demo Host)',
        email,
        avatar: 'https://i.pravatar.cc/150?img=47',
        password: bcrypt.hashSync(process.env.DEMO_PASSWORD || 'mybnb-demo', 10),
      })
    }

    const existing = await Houses.countDocuments({ host: host._id })
    if (existing > 0) return

    const guestEmail = 'guest@mybnb.app'
    let guest = await Users.findOne({ email: guestEmail })
    if (!guest) {
      guest = await Users.create({
        name: 'Alex (Demo Guest)',
        email: guestEmail,
        avatar: 'https://i.pravatar.cc/150?img=12',
        password: bcrypt.hashSync(require('crypto').randomBytes(16).toString('hex'), 10),
      })
    }

    for (const [i, h] of DEMO_HOUSES.entries()) {
      const house = await Houses.create({ ...h, photos: h.photos.map(img), host: host._id })
      const reviews = DEMO_REVIEWS.slice(0, (i % 3) + 1)
      for (const r of reviews) {
        await Reviews.create({ ...r, house: house._id, author: guest._id })
      }
    }
    console.log(`Seeded ${DEMO_HOUSES.length} demo listings`)
  } catch (err) {
    console.log('Demo seed failed:', err.message)
  }
}
