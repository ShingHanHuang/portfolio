const mongoose = require("mongoose");
const Schema = mongoose.Schema;

const ChunkSchema = new Schema(
  {
    chunkIndex: { type: Number, required: true },
    text: { type: String, required: true },
    embedding: { type: [Number], default: [] },
  },
  { _id: false }
);

const DocumentSchema = new Schema({
  filename: { type: String, required: true },
  text: { type: String, default: "" },
  chunks: { type: [ChunkSchema], default: [] },
  processingStatus: {
    type: String,
    enum: ["pending", "processing", "completed", "failed", "ready"],
    default: "pending",
  },
  processedAt: { type: Date, default: null },
});

module.exports = mongoose.model("Document", DocumentSchema);
