const http = require("http");
const fs = require("fs");
const path = require("path");
const db = require("./database")
const cookie = require("cookie")

require("dotenv").config()
const PORT = process.env.PORT || 3000

const indexHtml = fs.readFileSync(path.join(__dirname, "static", "index.html"));
const registerHtmlFile = fs.readFileSync(path.join(__dirname, "static", "registration.html"));
const scriptFile = fs.readFileSync(path.join(__dirname, "static", "script.js"));
const scriptAuthFile = fs.readFileSync(path.join(__dirname, "static", "auth.js"));
const loginFile = fs.readFileSync(path.join(__dirname, "static", "login.html"));
const styleFile = fs.readFileSync(path.join(__dirname, "static", "style.css"));
const validAuthTokens = []

const server = http.createServer((req, res) => {

  if (req.method === "GET") {
    switch (req.url) {
      case "/register": return res.end(registerHtmlFile)
      case "/style.css":
        res.writeHead(200, { "Content-Type": "text/css" })
        return res.end(styleFile)
      case "/auth.js": return res.end(scriptAuthFile)
      case "/login": return res.end(loginFile)
      default: return guarded(req, res)
    }
  }

  if (req.method === "POST") {
    switch (req.url) {
      case "/api/register": return registerUser(req, res)
      case "/api/login": return login(req, res)
      default: return guarded(req, res)
    }
  }

  res.statusCode = 404;
  return res.end("Error 404");
});


server.listen(PORT, "0.0.0.0", () => {
  console.log(`Server is running on port `, PORT)
});

const { Server } = require("socket.io")
const io = new Server(server)

io.use((socket, next) => {
  const cookie = socket.handshake.auth.cookie
  const credentionals = getCredentials(cookie)
  if (!credentionals) {
    next(new Error("no auth"))
  }

  socket.credentionals = credentionals
  next()
})


io.on("connection", async (socket) => {
  console.log("user connected id = " + socket.id)

  let userNickname = socket.credentionals?.login
  let userId = socket.credentionals?.userId
  console.log("userNickname:", userNickname, "userId:", userId)
  let messages = await db.getMessages()
  socket.emit("all_messages", messages)

  socket.on("new_message", (message) => {
    console.log(socket.id + ":" + message)
    db.addMessage(message, userId)
    io.emit("message", userNickname + ":" + message)
  })
})

function guarded(req, res) {
  const credentials = getCredentials(req.headers?.cookie)
  if (!credentials) {
    res.writeHead(302, { "Location": '/login' })
    return res.end()
  }

  if (req.method === "GET") {
    switch (req.url) {
      case "/": return res.end(indexHtml)
      case "/style.css": return res.end(styleFile)
      case "/script.js": return res.end(scriptFile)
    }
  }

  res.statusCode = 404;
  return res.end("Error 404");
}

function getCredentials(c = "") {
  const cookies = cookie.parse(c)
  const token = cookies?.token
  if (!token || !validAuthTokens.includes(token)) return null
  const [userId, login] = token.split('.')
  if (!userId || !login) return null
  return { userId, login }
}

function registerUser(req, res) {
  let data = ""

  req.on("data", function (chunk) {
    data += chunk
  })

  req.on("end", async function () {
    const user = JSON.parse(data)
    try {
      if (!user.login || !user.password) {
        return res.end("Login or password is empty")
      }

      if (await db.isUserExist(user.login)) {
        return res.end("User already exists")
      }

      await db.addUser(user)
      return res.end("Registration is completed!")
    } catch (error) {
      return res.end(error)
    }
  })

}

async function login(req, res) {
  let data = ''
  req.on('data', function (chunk) {
    data += chunk
  })
  req.on('end', async function () {
    console.log(data)
    try {
      const user = JSON.parse(data)
      const token = await db.getAuthToken(user)
      validAuthTokens.push(token)
      res.writeHead(200)
      res.end(token)
    }
    catch (e) {
      console.log(e)
      res.writeHead(500)
      return res.end("Error: " + e)
    }

  })
}