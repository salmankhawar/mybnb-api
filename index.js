// Require Packages
require('dotenv').config()
const createError = require('http-errors')
const express = require('express')
const bodyParser = require('body-parser')
const cookieParser = require('cookie-parser')
const logger = require('morgan')
const mongoose = require('mongoose')
const cors = require('cors')
const Users = require('./models/users')
const Bookings = require('./models/bookings')
const Houses = require('./models/houses')
const Reviews = require('./models/reviews')
const bcrypt = require('bcrypt')
const saltRounds = 10

// Build the App
const app = express()
app.set('trust proxy', 1)

// Middleware
app.use(logger('tiny'))
app.use(
  cors({
    credentials: true,
    origin: process.env.FE_URL,
  })
)
app.use(express.json())
app.use(express.urlencoded({ extended: false }))
app.use(bodyParser.urlencoded({ extended: true }))
app.use(bodyParser.json())
app.use(cookieParser())

// Database
mongoose.connect(
  process.env.MONGODB_URL,
  { useNewUrlParser: true, useUnifiedTopology: true, useFindAndModify: false },
  () => {
    console.log('Connected to MongoDB')
    require('./seed')()
  }
)

// Security
require('./express-sessions')(app)

// Adds review count and overall thumbs rating to each house
async function withReviewStats(houses) {
  const ids = houses.map((h) => h._id)
  const stats = await Reviews.aggregate([
    { $match: { house: { $in: ids } } },
    { $group: { _id: '$house', count: { $sum: 1 }, score: { $sum: '$rating' } } },
  ])
  const byId = Object.fromEntries(stats.map((s) => [String(s._id), s]))
  return houses.map((h) => {
    const s = byId[String(h._id)]
    return {
      ...h,
      reviews: s ? s.count : 0,
      rating: s ? (s.score >= 0 ? 1 : -1) : 0,
    }
  })
}

// Routes

// GET /
app.get('/', async (req, res) => {
  console.log(req.body)
  res.send('Hello from the Airbnb API')
})

// GET /houses
app.get('/houses', async (req, res) => {
  let search = {}
  if (req.query.name) {
    search.title = { $regex: req.query.name }
  }
  if (req.query.location) {
    search.location = req.query.location
  }
  if (req.query.rooms) {
    search.rooms = req.query.rooms
  }
  if (req.query.price) {
    search.price = { $lte: req.query.price }
  }
  if (req.query.user) {
    search.host = req.query.user
  }
  let houses = await Houses.find(search).sort(req.query.sort || 'price').lean()
  res.send(await withReviewStats(houses))
})

// GET /houses/:id
app.get('/houses/:id', async (req, res) => {
  try {
    let house = await Houses.findById(req.params.id)
      .populate({ path: 'host', select: 'name avatar' })
      .lean()
    if (!house) return res.status(404).send({ message: 'House not found' })
    let [withStats] = await withReviewStats([house])
    res.send(withStats)
  } catch (err) {
    res.status(404).send({ message: 'House not found' })
  }
})

// POST /houses
app.post('/houses', async (req, res) => {
  if (!req.isAuthenticated()) {
    res.send('not authorized')
  } else {
    req.body.host = req.user._id
    let house = await Houses.create(req.body)
    res.send(house)
  }
})

// PATCH /houses/:id
app.patch('/houses/:id', async (req, res) => {
  if (!req.isAuthenticated()) return res.send('not authorized')
  try {
    let house = await Houses.findById(req.params.id)
    if (!house || String(house.host) !== String(req.user._id)) {
      return res.status(403).send('not authorized')
    }
    const allowed = ['title', 'description', 'rooms', 'location', 'price', 'photos']
    allowed.forEach((key) => {
      if (req.body[key] !== undefined) house[key] = req.body[key]
    })
    house.updated = Date.now()
    await house.save()
    res.send(house)
  } catch (err) {
    res.status(400).send({ message: err.message })
  }
})

// DELETE /houses/:id
app.delete('/houses/:id', async (req, res) => {
  if (!req.isAuthenticated()) return res.send('not authorized')
  try {
    let house = await Houses.findById(req.params.id)
    if (!house || String(house.host) !== String(req.user._id)) {
      return res.status(403).send('not authorized')
    }
    await Reviews.deleteMany({ house: house._id })
    await Bookings.deleteMany({ house: house._id })
    await house.deleteOne()
    res.send({ deleted: true })
  } catch (err) {
    res.status(400).send({ message: err.message })
  }
})

// GET /bookings
app.get('/bookings', async (req, res) => {
  if (!req.isAuthenticated()) {
    res.send('not authorized')
  } else {
    try {
      let booking = await Bookings.findOne({
        house: req.query.house,
        author: req.user._id,
      })
      booking ? res.send(booking) : res.send('invalid')
    } catch (err) {
      console.log(err)
    }
  }
})

// POST /bookings
app.post('/bookings', async (req, res) => {
  if (!req.isAuthenticated()) {
    res.send('not authorized')
  } else {
    try {
      req.body.author = req.user._id
      let booking = await Bookings.create(req.body)
      res.send(booking)
    } catch (err) {
      console.log(err)
    }
  }
})

// GET /reviews
app.get('/reviews', async (req, res) => {
  try {
    let reviews = await Reviews.find({ house: req.query.house })
      .sort('-date')
      .populate({ path: 'author', select: 'name avatar' })
    res.send(reviews)
  } catch (err) {
    res.send([])
  }
})

// POST /reviews
app.post('/reviews', async (req, res) => {
  if (!req.isAuthenticated()) {
    res.send('not authorized')
  } else {
    let house = await Houses.findById(req.body.house).select('host')
    if (!house) return res.status(404).send('house not found')
    if (String(house.host) === String(req.user._id)) {
      return res.status(403).send('own listing')
    }
    req.body.author = req.user._id
    let review = await Reviews.create(req.body)
    res.send(review)
  }
})

// GET /profile
app.get('/profile', async (req, res) => {
  if (!req.isAuthenticated()) {
    res.send('not authorized')
  } else {
    let user = await Users.findById(req.user._id).select('name email avatar')
    res.send(user)
  }
})

// PATCH /profile
app.patch('/profile', async (req, res) => {
  if (!req.isAuthenticated()) {
    res.send('not authorized')
  } else {
    let user = await Users.findByIdAndUpdate(req.user._id, req.body, {
      new: true,
    }).select('name email avatar')
    res.send(user)
  }
})

// POST /login
app.post('/login', async (req, res) => {
  const findUser = await Users.findOne({
    email: req.body.email,
  })

  if (!findUser) {
    res.send('invalid email')
    return
  }

  const checkPass = bcrypt.compareSync(req.body.password, findUser.password)
  if (!checkPass) {
    res.send('invalid password')
    return
  }

  req.login(findUser, (err) => {
    if (err) {
      throw err
    }
    res.send(req.user.email)
  })
})

// POST /signup
app.post('/signup', async (req, res) => {
  try {
    if (
      await Users.findOne({
        email: req.body.email,
      })
    ) {
      res.send('User with this email already exists')
    } else {
      let user = await Users.create({
        name: req.body.name,
        email: req.body.email,
        avatar: req.body.avatar,
        password: bcrypt.hashSync(req.body.password, saltRounds),
      })

      req.login(user, () => {
        res.send(user)
      })
    }
  } catch (err) {
    console.log(err)
  }
})

// GET /logout
app.get('/logout', (req, res, next) => {
  req.logout(function (err) {
    if (err) {
      return next(err)
    }
    req.session.destroy(function (err) {
      if (err) {
        return next(err)
      }
      res.clearCookie('connect.sid')
      res.send('Logged out')
    })
  })
})

// Catch 404 and forward to error handler
app.use((req, res, next) => {
  next(createError(404))
})

// Error Handler
app.use((err, req, res, next) => {
  // Respond with an error
  res.status(err.status || 500)
  res.send({
    message: err,
  })
})

module.exports = app
