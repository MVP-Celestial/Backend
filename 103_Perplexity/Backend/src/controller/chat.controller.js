import { generateResponse, listModels, isValidModel, DEFAULT_MODEL_ID, classifyModelError } from "../services/ai.service.js";
import chatModel from "../models/chat.model.js";
import messageModel from "../models/message.model.js";
import { getIO } from "../sockets/server.socket.js";
import { marketContext } from "../services/market.service.js";

export async function sendMessage(req, res) {
    try {
        const { message, chatId, socketId, requestId } = req.body;
        const model = req.body.model || DEFAULT_MODEL_ID;

        if (!message?.trim()) {
            return res.status(400).json({ message: "Message is required" });
        }
        if (!isValidModel(model)) {
            return res.status(400).json({ message: `Unknown model: ${model}` });
        }

        let chat;
        if (chatId) {
            chat = await chatModel.findOne({ _id: chatId, user: req.user.id });
            if (!chat) {
                return res.status(404).json({ message: "Chat not found" });
            }
        } else {
            const title = message.trim().split(/\s+/).slice(0, 6).join(" ");
            chat = await chatModel.create({
                user: req.user.id,
                title: title.slice(0, 160),
            });
        }

        const userMessage = await messageModel.create({
            chat: chat._id,
            content: message.trim(),
            sender: "user",
        });

        // Live progress for the client's thinking indicator (optional).
        const onStatus = socketId && requestId
            ? (state) => getIO().to(socketId).emit("chat:status", { requestId, state })
            : undefined;

        // Questions asked from the Finance page get the live market numbers as context.
        // The stored user message stays exactly what they typed.
        let prompt = message.trim();
        const financeRegion = /^finance:(IN|US|CRYPTO)$/.exec(String(req.body.context || ""))?.[1];
        if (financeRegion) {
            try {
                prompt = `${await marketContext(financeRegion)}

Question: ${prompt}`;
            } catch (e) {
                console.error("Market context failed:", e.message); // answer without it
            }
        }

        const { content, citations } = await generateResponse(prompt, { onStatus, model });
        const aiMsg = await messageModel.create({
            chat: chat._id,
            content,
            citations,
            sender: "assistant",
            model,
        });

        chat.lastMessageAt = new Date();
        await chat.save();

        return res.json({
            chat,
            userMsg: userMessage,
            aiMsg,
        });
    } catch (error) {
        console.error("Send message failed:", error);
        const reasons = {
            rate_limit: [429, "The AI model is rate-limited right now. Wait a few seconds and retry, or switch models."],
            overloaded: [503, "The AI model is overloaded right now. Please retry in a moment."],
            network: [502, "Couldn't reach the AI provider. Check your internet connection and retry."],
            auth: [500, "The AI provider rejected the API key. Check GEMINI_API_KEY / GROQ_API_KEY in Backend/.env."],
            model: [500, "This model isn't available for your API key. Pick another model."],
            empty: [502, "The model returned an empty answer. Please retry."],
        };
        const [status, message] = reasons[classifyModelError(error)] || [500, "Something went wrong while answering. Please retry."];
        return res.status(status).json({ message });
    }
}

export async function getChats(req, res) {
    const user = req.user;

    const chats = await chatModel.find({ user: user.id }).sort({ pinned: -1, createdAt: -1 });



    res.status(200).json({ 
        message: "Chats retrieved successfully",
        chats
    });


}


export async function getMessages(req, res) {
    const {chatId} = req.params;

    const chat = await chatModel.findOne({
        _id: chatId,
        user: req.user.id
    })

    if (!chat) {
        return res.status(404).json({

            message: "Chat not found"
        })
    }

    const messages = await messageModel.find({ chat: chat._id }).sort({ createdAt: 1 });

    return res.status(200).json({
        message: "Messages retrieved successfully",
        messages
    })
}



export async function updateChat(req, res) {
    const { chatId } = req.params;
    const { title, pinned, status } = req.body || {};
    const updates = {};

    if (title !== undefined) {
        if (typeof title !== "string" || !title.trim() || title.trim().length > 160) {
            return res.status(400).json({ message: "Title must be 1-160 characters" });
        }
        updates.title = title.trim();
    }
    if (pinned !== undefined) {
        if (typeof pinned !== "boolean") {
            return res.status(400).json({ message: "pinned must be true or false" });
        }
        updates.pinned = pinned;
    }
    if (status !== undefined) {
        if (!["active", "archived"].includes(status)) {
            return res.status(400).json({ message: "Invalid status" });
        }
        updates.status = status;
    }
    if (!Object.keys(updates).length) {
        return res.status(400).json({ message: "Nothing to update" });
    }

    try {
        const chat = await chatModel.findOneAndUpdate(
            { _id: chatId, user: req.user.id },
            updates,
            { returnDocument: "after" }
        );
        if (!chat) {
            return res.status(404).json({ message: "Chat not found" });
        }
        return res.status(200).json({ message: "Chat updated successfully", chat });
    } catch (error) {
        console.error("Update chat failed:", error.message);
        return res.status(500).json({ message: "Unable to update chat" });
    }
}

export async function deleteChat(req, res) {
    const { chatId } = req.params;

    try {
        const chat = await chatModel.findOneAndDelete({ _id: chatId, user: req.user.id });
        if (!chat) {
            return res.status(404).json({ message: "Chat not found" });
        }
        await messageModel.deleteMany({ chat: chat._id }); //delete all messages associated with the chat
        return res.status(200).json({ message: "Chat deleted successfully" });
    } catch (error) {
        console.error("Delete chat failed:", error.message);
        return res.status(500).json({ message: "Unable to delete chat" });
    }
}

export function getModels(req, res) {
    res.status(200).json({ models: listModels(), defaultModel: DEFAULT_MODEL_ID });
}


// Like / dislike an assistant message. feedback: "up" | "down" | null (clear)
export async function setMessageFeedback(req, res) {
    const { messageId } = req.params;
    const { feedback } = req.body || {};

    if (![ "up", "down", null ].includes(feedback)) {
        return res.status(400).json({ message: 'feedback must be "up", "down" or null' });
    }

    try {
        const msg = await messageModel.findOne({ _id: messageId, sender: "assistant" });
        if (!msg) return res.status(404).json({ message: "Message not found" });

        // only the owner of the chat may rate its messages
        const chat = await chatModel.findOne({ _id: msg.chat, user: req.user.id });
        if (!chat) return res.status(404).json({ message: "Message not found" });

        msg.feedback = feedback;
        await msg.save();
        return res.status(200).json({ message: "Feedback saved", feedback: msg.feedback });
    } catch (error) {
        console.error("Set feedback failed:", error.message);
        return res.status(500).json({ message: "Unable to save feedback" });
    }
}
