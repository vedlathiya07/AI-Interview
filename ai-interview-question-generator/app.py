import os
import logging
from flask import Flask, request, jsonify, render_template
from dotenv import load_dotenv
from google import genai
from google.genai.errors import APIError

# Configure logging
logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(levelname)s - %(message)s')

# Load environment variables from .env file
load_dotenv()

app = Flask(__name__)

# Verify GEMINI_API_KEY exists at startup
api_key = os.getenv("GEMINI_API_KEY")
if not api_key:
    logging.warning("GEMINI_API_KEY environment variable is missing from .env. The app will prompt the user to set it.")

def get_gemini_client():
    """Initializes and returns the Gemini client using the environment variable."""
    key = os.getenv("GEMINI_API_KEY")
    if not key:
        return None
    return genai.Client(api_key=key)

@app.route('/')
def index():
    """Renders the main web page."""
    return render_template('index.html')

@app.route('/generate', methods=['POST'])
def generate_questions():
    """
    Accepts topic, difficulty, question_type, and count in JSON format,
    validates the input, builds a prompt, calls the Gemini API, and returns
    the generated questions.
    """
    # 1. Parse JSON input data
    data = request.get_json() or {}
    topic = data.get('topic', '').strip()
    difficulty = data.get('difficulty', '').strip()
    question_type = data.get('question_type', '').strip()
    count = data.get('count')

    # 2. Validate input variables
    if not topic:
        return jsonify({"success": False, "error": "Topic or skill cannot be empty."}), 400
    
    if not difficulty or difficulty not in ["Beginner", "Intermediate", "Advanced"]:
        return jsonify({"success": False, "error": "Invalid difficulty level selected."}), 400
        
    if not question_type or question_type not in ["Technical Questions", "MCQs", "HR Questions", "Coding Questions", "Mixed Questions"]:
        return jsonify({"success": False, "error": "Invalid question type selected."}), 400

    try:
        count = int(count)
        if count not in [5, 10, 15]:
            return jsonify({"success": False, "error": "Number of questions must be 5, 10, or 15."}), 400
    except (ValueError, TypeError):
        return jsonify({"success": False, "error": "Invalid question count."}), 400

    # 3. Check if Gemini Client is initialized
    client = get_gemini_client()
    if not client:
        return jsonify({
            "success": False, 
            "error": "Gemini API key is missing. Please configure GEMINI_API_KEY in your .env file."
        }), 500

    # 4. Formulate the specific instructions for each question type
    type_instruction = ""
    if question_type == "Technical Questions":
        type_instruction = (
            "For each question, provide the technical question followed immediately by a short, "
            "precise answer (2-4 sentences) that is easy to understand and remember."
        )
    elif question_type == "MCQs":
        type_instruction = (
            "For each question, generate a multiple-choice question with 4 options (A, B, C, D) "
            "and clearly indicate the correct answer along with a brief, helpful explanation."
        )
    elif question_type == "HR Questions":
        type_instruction = (
            "For each question, provide a common HR/behavioral question and a sample professional "
            "answer that highlights key soft skills, teamwork, and problem-solving, structured using STAR methodology if applicable."
        )
    elif question_type == "Coding Questions":
        type_instruction = (
            "For each question, provide a coding problem statement, clear input/output examples, "
            "constraints, and a step-by-step description of the expected optimal approach (with time/space complexity) "
            "rather than full source code, so the student can practice writing the solution."
        )
    elif question_type == "Mixed Questions":
        type_instruction = (
            "Provide a balanced mix of technical questions, MCQs, HR questions, and coding questions. "
            "Ensure each question adheres strictly to its respective formatting standard (options for MCQs, "
            "approaches for coding, etc.)."
        )

    # Combine instructions into the final prompt
    prompt = (
        f"You are an expert technical interviewer and placement mentor. "
        f"Generate interview preparation questions for the topic: {topic}. "
        f"Difficulty level: {difficulty}. "
        f"Question type: {question_type}. "
        f"Number of questions: {count}. "
        f"Keep the language simple, clear, and useful for college students preparing for IT placements. "
        f"Format the output neatly using clear, beautiful markdown with numbered questions. "
        f"{type_instruction}"
    )

    try:
        logging.info(f"Sending prompt to Gemini API for topic: {topic} (Type: {question_type}, Difficulty: {difficulty})")
        
        # 5. Call Gemini API using google-genai SDK
        response = client.models.generate_content(
            model="gemini-2.5-flash",
            contents=prompt
        )
        
        # Check if response exists
        if not response or not response.text:
            return jsonify({"success": False, "error": "Received empty content from Gemini API. Please try again."}), 502

        logging.info("Questions successfully generated by Gemini API.")
        return jsonify({
            "success": True,
            "questions": response.text,
            "metadata": {
                "topic": topic,
                "difficulty": difficulty,
                "question_type": question_type,
                "count": count
            }
        })

    except APIError as e:
        logging.error(f"Gemini API Error: {str(e)}")
        # Extract message if possible
        error_msg = getattr(e, 'message', str(e))
        return jsonify({"success": False, "error": f"Gemini API Error: {error_msg}"}), 502
    except Exception as e:
        logging.error(f"Unexpected exception: {str(e)}")
        return jsonify({"success": False, "error": "An unexpected server error occurred. Please check your network connection and try again."}), 500

if __name__ == '__main__':
    # Run the application locally
    app.run(debug=True, host='127.0.0.1', port=5000)
