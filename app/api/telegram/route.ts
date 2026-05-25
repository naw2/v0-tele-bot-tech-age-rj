import { NextRequest, NextResponse } from "next/server"

const TELEGRAM_BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN
const GEMINI_API_KEY = process.env.GEMINI_API_KEY

interface TelegramMessage {
  message?: {
    chat: {
      id: number
    }
    text?: string
    from?: {
      first_name?: string
    }
  }
}

async function sendTelegramMessage(chatId: number, text: string) {
  const url = `https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendMessage`
  
  const response = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      chat_id: chatId,
      text: text,
      parse_mode: "Markdown",
    }),
  })

  console.log("[v0] Telegram response status:", response.status)
  return response
}

async function getGeminiResponse(prompt: string): Promise<string> {
  console.log("[v0] Getting Gemini response for prompt:", prompt.substring(0, 50))
  console.log("[v0] GEMINI_API_KEY exists:", !!GEMINI_API_KEY)
  
  if (!GEMINI_API_KEY) {
    console.log("[v0] GEMINI_API_KEY not found, returning echo response")
    return `I received your message: "${prompt}"\n\n(Gemini API key not configured yet)`
  }

  try {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${GEMINI_API_KEY}`
    console.log("[v0] Calling Gemini API...")
    
    const response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              {
                text: prompt,
              },
            ],
          },
        ],
        generationConfig: {
          temperature: 0.7,
          maxOutputTokens: 1024,
        },
      }),
    })

    console.log("[v0] Gemini API response status:", response.status)
    const responseText = await response.text()
    console.log("[v0] Gemini API response body:", responseText.substring(0, 200))

    if (!response.ok) {
      console.error("[v0] Gemini API error response:", responseText)
      throw new Error(`Gemini API error: ${response.status} - ${responseText}`)
    }

    const data = JSON.parse(responseText)
    const generatedText = data.candidates?.[0]?.content?.parts?.[0]?.text

    if (!generatedText) {
      console.error("[v0] No text in Gemini response:", JSON.stringify(data))
      throw new Error("No response from Gemini")
    }

    console.log("[v0] Gemini response generated successfully")
    return generatedText
  } catch (error) {
    console.error("[v0] Gemini error:", error)
    const errorMsg = error instanceof Error ? error.message : String(error)
    return `I encountered an error: ${errorMsg}\n\nPlease try again or contact the bot administrator.`
  }
}

export async function POST(request: NextRequest) {
  try {
    console.log("[v0] Received webhook request")
    
    if (!TELEGRAM_BOT_TOKEN) {
      console.error("[v0] Missing TELEGRAM_BOT_TOKEN")
      return NextResponse.json({ error: "Missing bot token" }, { status: 500 })
    }

    const body: TelegramMessage = await request.json()
    console.log("[v0] Request body:", JSON.stringify(body).substring(0, 100))
    
    if (!body.message?.text || !body.message?.chat?.id) {
      console.log("[v0] No message or chat ID found")
      return NextResponse.json({ ok: true })
    }

    const chatId = body.message.chat.id
    const userMessage = body.message.text
    const userName = body.message.from?.first_name || "User"

    console.log("[v0] Chat ID:", chatId, "Message:", userMessage)

    if (userMessage === "/start") {
      await sendTelegramMessage(
        chatId,
        `Hello ${userName}!\n\nI'm your AI assistant powered by Gemini. Send me any message and I'll help you!\n\nYou can ask me:\n- Questions on any topic\n- Help with writing or coding\n- Creative ideas and suggestions\n- And much more!`
      )
      return NextResponse.json({ ok: true })
    }

    const aiResponse = await getGeminiResponse(userMessage)
    console.log("[v0] AI response:", aiResponse.substring(0, 100))
    
    await sendTelegramMessage(chatId, aiResponse)

    return NextResponse.json({ ok: true })
  } catch (error) {
    console.error("[v0] Telegram webhook error:", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}

export async function GET() {
  return NextResponse.json({ 
    status: "ok",
    message: "TeleBot TechAge is running",
    version: "1.0.0"
  })
}
