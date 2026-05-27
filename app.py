from flask import Flask, request, jsonify, render_template
from langchain_chroma import Chroma
from langchain_huggingface import HuggingFaceEmbeddings
from langchain_ollama import ChatOllama
import re

app = Flask(__name__, static_folder="static", template_folder="templates")

# ── Models & RAG Setup ────────────────────────────────────────────────────────
embeddings = HuggingFaceEmbeddings(model_name="sentence-transformers/all-MiniLM-L6-v2")
vectordb   = Chroma(persist_directory="vector_db", embedding_function=embeddings)
retriever  = vectordb.as_retriever(search_kwargs={"k": 4})

# Using ChatOllama for natural conversational flow
llm = ChatOllama(model="llama3.2:3b", temperature=0.3)

# ── Security Guardrails ───────────────────────────────────────────────────────
SENSITIVE_PATTERNS = [
    r'password\s*[:=]\s*\S+',
    r'passwd\s*[:=]\s*\S+',
    r'token\s*[:=]\s*\S+',
    r'api[_-]?key\s*[:=]\s*\S+',
    r'secret\s*[:=]\s*\S{6,}',
]

SENSITIVE_WARNING = "⚠️ **Security Alert:** Please do not share actual passwords, tokens, or credentials in this chat. This assistant helps with architecture and onboarding steps. Actual values should be securely passed to Vault Ops."

def is_sensitive(msg):
    return any(re.search(p, msg, re.IGNORECASE) for p in SENSITIVE_PATTERNS)

# ── The Senior Engineer Brain (XML Optimized for 3B Models) ───────────────────
PROMPT_TEMPLATE = """You are a Senior HashiCorp Vault Platform Engineer.
Your job is to help developers onboard their applications to Vault, architect solutions, and troubleshoot errors.

<RULES>
1. NEVER output ```bash code blocks or CLI commands unless the user explicitly asks for a command, or if they are troubleshooting a specific error.
2. Speak in short, conversational, human paragraphs.
3. If the user asks a follow-up question, answer it in the context of the previous messages.
4. ONLY use the information inside the <CONTEXT> tags. Do not invent configurations or parameters.
5. IF ONBOARDING: You must determine Platform (AWS, Kubernetes, VM, GitHub) and Secret Type (KV, Oracle DB, LDAP). If missing, ask exactly ONE conversational question to find out.
6. IF TROUBLESHOOTING: Identify the root cause from the context, and provide the exact actionable Vault CLI command to verify or fix it.
7. UNSUPPORTED FEATURES (e.g., Azure Auth, Postgres, PKI, JWT): Politely state: "This use case is not currently supported by the Vault self-service platform. A Vault engineer will get in touch with you shortly."
</RULES>

<PREVIOUS_CONVERSATION>
{chat_history}
</PREVIOUS_CONVERSATION>

<CONTEXT>
{context}
</CONTEXT>

User Question: {user_input}
Response:"""

def format_history_to_string(history_list):
    """Converts history to a simple string block so the 3B model doesn't lose context."""
    if not history_list:
        return "No previous conversation."
    
    formatted = ""
    for msg in history_list:
        formatted += f"User: {msg.get('user', '')}\nEngineer: {msg.get('assistant', '')}\n\n"
    return formatted.strip()

# ── Routes ────────────────────────────────────────────────────────────────────
@app.route("/")
def index():
    return render_template("index.html")

@app.route("/chat", methods=["POST"])
def chat():
    data = request.get_json()
    user_msg = data.get("message", "").strip()
    history = data.get("history", [])

    if not user_msg:
        return jsonify({"response": "Please enter a message."})

    # Security Check
    if is_sensitive(user_msg):
        return jsonify({"response": SENSITIVE_WARNING})

    # 1. Memory Context Fix: Combine the last AI message with the new user query 
    # to ensure the vector database pulls the right context for follow-up questions.
    search_query = user_msg
    if history:
        last_bot_msg = history[-1].get('assistant', '')
        search_query = f"{last_bot_msg} {user_msg}"

    # 2. Retrieve relevant docs based on the combined query
    docs = retriever.invoke(search_query)
    context_text = "\n\n".join(d.page_content for d in docs)

    # 3. Format the strict string prompt
    formatted_prompt = PROMPT_TEMPLATE.format(
        chat_history=format_history_to_string(history),
        context=context_text,
        user_input=user_msg
    )

    # 4. Get LLM response directly via string invoke
    response = llm.invoke(formatted_prompt)
    
    return jsonify({"response": response.content})

if __name__ == "__main__":
    app.run(debug=True, port=5000)