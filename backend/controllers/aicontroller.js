const { GoogleGenAI, Type } = require('@google/genai');
const Doctor = require('../models/Doctor');
const Department = require('../models/Department');

const getAiClient = () => {
  if (!process.env.GEMINI_API_KEY) {
    throw new Error('GEMINI_API_KEY is not configured in environment variables.');
  }
  return new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
};

const ALLOWED_IMAGE_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

const recommendDoctor = async (req, res) => {
  try {
    const { messages, symptoms, patientInfo, image } = req.body;

    // Normalize input: support both multi-turn `messages` and legacy `{ symptoms }`
    const normalizedMessages = Array.isArray(messages) && messages.length > 0
      ? messages
          .filter((m) => m && typeof m.content === 'string' && m.content.trim().length > 0)
          .map((m) => ({
            role: m.role === 'assistant' ? 'assistant' : 'user',
            content: m.content.trim(),
          }))
      : symptoms && typeof symptoms === 'string' && symptoms.trim().length > 0
        ? [{ role: 'user', content: symptoms.trim() }]
        : [];

    const hasValidImage =
      image &&
      typeof image.base64 === 'string' &&
      image.base64.trim().length > 0 &&
      ALLOWED_IMAGE_MIME_TYPES.includes(image.mimeType);

    if (image && !hasValidImage) {
      return res.status(400).json({
        message: 'Unsupported image format. Please upload a JPEG, PNG, or WebP image.',
      });
    }

    if (normalizedMessages.length === 0 && !hasValidImage) {
      return res.status(400).json({
        message: 'Please describe your symptoms or upload an image.',
      });
    }

    const departments = await Department.find({ isActive: true });
    if (departments.length === 0) {
      return res.status(404).json({ message: 'No active departments found.' });
    }

    const departmentCodes = departments.map((d) => d.code);
    const departmentDetailsText = departments
      .map((d) => `${d.code} (${d.name})`)
      .join(', ');

    const assistantTurnCount = normalizedMessages.filter((m) => m.role === 'assistant').length;
    const userMessageCount = normalizedMessages.filter((m) => m.role === 'user').length;
    const latestUserText =
      normalizedMessages
        .slice()
        .reverse()
        .find((m) => m.role === 'user')?.content || '';
    const wantsImmediateRecommendation =
      /\b(recommend a doctor now|book now|skip|show doctors)\b/i.test(latestUserText);

    const conversationText = normalizedMessages
      .map((m) => `${m.role === 'assistant' ? 'Assistant' : 'Patient'}: ${m.content}`)
      .join('\n');

    const ageGroup = patientInfo?.ageGroup || 'Not specified';
    const gender = patientInfo?.gender || 'Not specified';

    const prompt = `
      You are an empathetic medical triage assistant for ApexHealth Hospital Management System.
      Analyze the patient's conversation and profile, and either ask 1 clarifying follow-up question OR provide the final department recommendation.

      Available Active Departments: ${departmentDetailsText}

      Patient Profile:
      - Age Group: ${ageGroup}
      - Gender: ${gender}
      - User turns so far: ${userMessageCount}
      - Follow-up questions asked so far: ${assistantTurnCount}

      Conversation History:
      ${conversationText || 'Patient uploaded an image for visual triage.'}

      Triage Rules:
      1. Language: Respond in the SAME language the patient used (English, Sinhala, or Singlish such as "oluwa ridenw").
      2. Multimodal Analysis: If an image is attached (e.g., skin rash, swelling, physical symptom, medical prescription, or lab report), acknowledge what is visible without diagnosing, and include a brief safety reminder that visual AI analysis is not a definitive medical diagnosis.
      3. Age Group: If patientInfo.ageGroup is "Child (<12)" or "Teen (12-17)", strongly prefer "PED" (Pediatrics) unless the issue is clearly surgical, orthopedic, or dermatological.
      4. Never Jump to Final Recommendation on Turn 1–2: While user turns so far (${userMessageCount}) < 3, you MUST set status to "ASK_FOLLOWUP" (even if an image was uploaded or symptoms seem clear), UNLESS:
         - The patient describes a critical life-threatening emergency (e.g., severe chest pain, difficulty breathing, stroke symptoms, heavy bleeding), OR
         - The patient explicitly asks to "recommend a doctor now" or "book now".
      5. In ASK_FOLLOWUP mode: Acknowledge what the user shared, ask 1 clear, empathetic follow-up question (e.g., duration, severity, associated symptoms), and provide 2–3 short clickable quickReplies (including "Recommend a doctor now" as an option).
      6. Transition to FINAL_RECOMMENDATION: Once user turns so far (${userMessageCount}) >= 3 (or follow-up questions asked >= 2, or emergency/explicit request), set status to "FINAL_RECOMMENDATION".
      7. Fallback Department: If symptoms are general (e.g., mild fever, common cold, general checkup) or unclear, default departmentCode to "OPD" if available.
      8. Respond ONLY with valid JSON matching the schema.
    `;

    const contents = [prompt];
    if (hasValidImage) {
      contents.push({
        inlineData: {
          data: image.base64,
          mimeType: image.mimeType,
        },
      });
    }

    const ai = getAiClient();
    const response = await ai.models.generateContent({
      model: 'gemini-3.5-flash-lite',
      contents,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            status: {
              type: Type.STRING,
              enum: ['ASK_FOLLOWUP', 'FINAL_RECOMMENDATION'],
              description: 'Whether to ask a clarifying follow-up question or return the final recommendation.',
            },
            followUpQuestion: {
              type: Type.STRING,
              description: 'Short, empathetic clarifying question if status is ASK_FOLLOWUP.',
            },
            quickReplies: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: '2-3 short clickable answer options for the user when status is ASK_FOLLOWUP.',
            },
            recommendation: {
              type: Type.OBJECT,
              description: 'Populated when status is FINAL_RECOMMENDATION.',
              properties: {
                departmentCode: {
                  type: Type.STRING,
                  enum: departmentCodes,
                  description: 'Exact code of the recommended active department.',
                },
                urgency: {
                  type: Type.STRING,
                  enum: ['Normal', 'Urgent', 'Emergency'],
                  description: 'Urgency level based on symptoms.',
                },
                reason: {
                  type: Type.STRING,
                  description: 'Brief explanation (1-2 sentences) why this department is recommended.',
                },
                preparationTip: {
                  type: Type.STRING,
                  description: 'One short practical tip before visiting.',
                },
              },
              required: ['departmentCode', 'urgency', 'reason', 'preparationTip'],
            },
          },
          required: ['status'],
        },
      },
    });

    const rawText = (response.text || '')
      .replace(/^```json\s*/i, '')
      .replace(/```\s*$/i, '')
      .trim();
    const aiResult = JSON.parse(rawText);

    // Enforce max 2 follow-ups unless user explicitly wants to skip
    if (
      aiResult.status === 'ASK_FOLLOWUP' &&
      !wantsImmediateRecommendation &&
      assistantTurnCount < 2 &&
      aiResult.followUpQuestion
    ) {
      return res.status(200).json({
        status: 'ASK_FOLLOWUP',
        followUpQuestion: aiResult.followUpQuestion,
        quickReplies: Array.isArray(aiResult.quickReplies) ? aiResult.quickReplies.slice(0, 3) : [],
      });
    }

    const rec = aiResult.recommendation || {};
    const selectedDept =
      departments.find((d) => d.code === rec.departmentCode) ||
      departments.find((d) => d.code === 'OPD') ||
      departments[0];

    const matchingDoctors = await Doctor.find({
      department: selectedDept._id,
    })
      .populate('user', 'name email phone')
      .populate('department', 'name code');

    return res.status(200).json({
      status: 'FINAL_RECOMMENDATION',
      analysis: {
        departmentCode: selectedDept.code,
        urgency: rec.urgency || 'Normal',
        reason: rec.reason || 'Based on your symptoms, we recommend consulting this department.',
        preparationTip: rec.preparationTip || 'Bring any previous medical reports or prescriptions.',
        departmentName: selectedDept.name,
        departmentId: selectedDept._id,
      },
      doctors: matchingDoctors,
    });
  } catch (error) {
    console.error('AI Recommendation Error:', error);
    return res.status(500).json({ message: 'Failed to analyze symptoms. Please try again.' });
  }
};

module.exports = { recommendDoctor };
