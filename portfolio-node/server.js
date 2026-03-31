// 3 constant variables requiring express, path, and body-parser
require("dotenv").config();
const express = require("express");
const path = require("path");
const bodyParser = require("body-parser");

const { OpenAI } = require("openai");
const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

const mongoose = require("mongoose");
mongoose
  .connect(process.env.MONGO_URI)
  .then(async () => {
    await retrievalService.initialize();
    app.listen(PORT, () => {
      console.log(`Server running on port ${PORT}`);
    });
  })
  .catch((err) => console.error(err));

const multer = require("multer");
const Interaction = require("./models/Interaction");
const EventLog = require("./models/EventLog");
const Document = require("./models/Document");
const documentProcessor = require("./services/documentProcessor");
const embeddingService = require("./services/embeddingService");
const retrievalService = require("./services/retrievalService");
const confidenceCalculator = require("./services/confidenceCalculator");

const upload = multer({ dest: path.join(__dirname, "uploads/") });
// Creates the Express app
const app = express();

// Serves static files from the "public" folder
app.use(express.static(path.join(__dirname, "public")));

// 3. Middleware to parse JSON data
app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: true }));

app.get("/", (_req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

app.get("/contact", (_req, res) => {
  res.sendFile(path.join(__dirname, "public", "contact.html"));
});

// Handle form submission using the fetch() API
// app.post('/api/contact', (req, res) => {
//   const { name, email, message } = req.body || {};

//   if (!name || !email || !message) {
//     return res.status(400).json({ confirmation: 'Please fill in name, email, and message.' });
//   }

//   console.log('New contact submission:', { name, email, message });
//   res.json({ confirmation: 'Thanks for reaching out! I will get back to you soon.' });
//   console.log('res:', { res });
// });

app.post("/submit-prompt", async (req, res) => {
  const { messages } = req.body;
  if (!messages) {
    return res.status(400).send("Invalid input");
  }
  try {
    const response = await openai.chat.completions.create({
      model: "gpt-4.1-mini",
      messages: [{ role: "user", content: messages }],
      max_tokens: 100,
    });
    const botResponse = response.choices[0].message.content.trim();
    const interaction = new Interaction({
      userInput: messages,
      botResponse: botResponse,
    });
    await interaction.save();
    res.json({ botResponse });
  } catch (error) {
    console.error("Error interacting with OpenAI API:", error.message);
    res.status(500).send("Server Error");
  }
});
app.post("/log-event", async (req, res) => {
  const { eventType, elementName, timestamp } = req.body;
  try {
    // Log the event to MongoDB
    const event = new EventLog({ eventType, elementName, timestamp });
    await event.save();
    res.status(200).send("Event logged successfully");
  } catch (error) {
    console.error("Error logging event:", error.message);
    res.status(500).send("Server Error");
  }
});

app.post("/upload-document", upload.single("document"), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: "No file uploaded." });
  }

  try {
    const processed = await documentProcessor.processDocument(req.file);

    const chunksWithEmbeddings = await embeddingService.generateEmbeddings(
      processed.chunks.map((chunk, index) => ({ chunkIndex: index, text: chunk.text }))
    );

    const doc = new Document({
      filename: req.file.originalname,
      text: processed.fullText,
      chunks: chunksWithEmbeddings,
      processingStatus: "completed",
      processedAt: new Date(),
    });
    await doc.save();

    await retrievalService.rebuildIndex();

    res.json({
      status: "completed",
      filename: doc.filename,
      chunkCount: doc.chunks.length,
    });
  } catch (err) {
    console.error("Document processing error:", err.message);
    res.status(500).json({ error: "Failed to process document" });
  }
});

app.post("/chat", async (req, res) => {
  const { input, retrievalMethod = "semantic" } = req.body;
  if (!input) {
    return res.status(400).json({ error: "Missing input" });
  }

  try {
    // Retrieve relevant chunks
    const retrievedDocs = await retrievalService.retrieve(input, {
      method: retrievalMethod === "TFIDF" ? "tfidf" : "semantic",
      topK: 3,
    });

    // Build augmented prompt
    const context = retrievedDocs.length > 0
      ? retrievedDocs.map((d, i) => `[${i + 1}] ${d.chunkText}`).join("\n\n")
      : "No relevant documents found.";

    const augmentedMessages = [
      {
        role: "system",
        content: `You are a helpful assistant. Use the following retrieved context to answer the user's question.\n\nContext:\n${context}`,
      },
      { role: "user", content: input },
    ];

    // Call OpenAI with logprobs for confidence
    const response = await openai.chat.completions.create({
      model: "gpt-4.1-mini",
      messages: augmentedMessages,
      max_tokens: 500,
      logprobs: true,
      top_logprobs: 1,
    });

    const botResponse = response.choices[0].message.content.trim();
    const logprobs = response.choices[0].logprobs?.content || null;

    // Calculate confidence metrics
    const confidenceMetrics = confidenceCalculator.calculate({
      retrievedDocs,
      retrievalMethod,
      responseLogprobs: logprobs,
    });

    // Map retrieved docs for storage
    const retrievedDocuments = retrievedDocs.map((d) => ({
      docName: d.documentName,
      chunkIndex: d.chunkIndex,
      chunkText: d.chunkText,
      relevanceScore: d.relevanceScore,
    }));

    // Save interaction
    const interaction = new Interaction({
      userInput: input,
      botResponse,
      retrievalMethod,
      retrievedDocuments,
      confidenceMetrics,
    });
    await interaction.save();

    res.json({ botResponse, retrievedDocuments, confidenceMetrics });
  } catch (error) {
    console.error("Error in /chat:", error.message);
    res.status(500).json({ error: "Server Error" });
  }
});

app.get("/documents", async (_req, res) => {
  try {
    const docs = await Document.find(
      {},
      "filename processingStatus processedAt"
    ).sort({ _id: -1 });
    res.json(docs);
  } catch (err) {
    console.error("Error fetching documents:", err.message);
    res.status(500).send("Server Error");
  }
});

// 7. Start the server
const PORT = process.env.PORT || 3000;
