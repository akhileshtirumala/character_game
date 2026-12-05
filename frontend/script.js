
/* =========================================
   CHARACTR - COMPLETE LIVE QUIZ ENGINE
========================================= */

const API_BASE_URL = "http://127.0.0.1:8000";
const RESULT_KEY = "charactr.completed.v1";
const stage = document.querySelector(".quiz-stage");


// =========================================
// HTML ELEMENTS
// =========================================

const questionContent = document.querySelector(".question-content");
const quizHeader = document.querySelector(".quiz-header");
const progressInfo = document.querySelector(".progress-info");
const progressTrack = document.querySelector(".progress-track");

const questionCounter = document.getElementById("questionCounter");
const progressFill = document.getElementById("progressFill");
const resetButton = document.getElementById("resetButton");
const nextButton = document.getElementById("nextButton");
const selectionMessage = document.getElementById("selectionMessage");

let answerGrid;
let questionText;
let questionKicker;
let instruction;


// Get elements inside the question area.
// These are refreshed when restarting the quiz.

function cacheQuestionElements() {
    answerGrid = document.getElementById("answerGrid");
    questionText = document.getElementById("questionText");
    questionKicker = document.querySelector(".question-kicker");
    instruction = document.querySelector(".instruction");
}

cacheQuestionElements();


// Save original HTML for restarting without reloading.

const originalQuestionHTML = questionContent.innerHTML;
const originalHeaderHTML = quizHeader.innerHTML;


// =========================================
// QUIZ STATE
// =========================================

let questions = [];
let answers = [];

let currentQuestion = 0;
let selectedAnswer = null;

let isLoading = false;
let isSubmitting = false;
let loadFailed = false;
let quizFinished = false;


// =========================================
// API REQUEST WITH TIMEOUT
// =========================================

async function requestJSON(url, options = {}) {

    const controller = new AbortController();

    const timeout = setTimeout(() => {
        controller.abort();
    }, 15000);

    try {

        const response = await fetch(url, {
            ...options,
            signal: controller.signal
        });

        const data = await response.json().catch(() => ({}));

        return { response, data };

    } catch (error) {

        if (error.name === "AbortError") {
            throw new Error(
                "Request timed out. Check your backend server."
            );
        }

        throw error;

    } finally {

        clearTimeout(timeout);

    }
}


// =========================================
// LOAD QUESTIONS FROM FASTAPI
// =========================================

async function loadQuestions() {

    if (isLoading) return;

    isLoading = true;
    resetButton.disabled = true;
    loadFailed = false;

    nextButton.disabled = true;
    nextButton.hidden = false;
    nextButton.textContent = "LOADING...";

    selectionMessage.textContent = "CONNECTING TO SERVER...";

    questionText.textContent = "LOADING QUESTIONS...";

    try {

        const { response, data } = await requestJSON(
            `${API_BASE_URL}/questions/`
        );

        if (!response.ok) {
            throw new Error("Could not load questions.");
        }

        if (
            !Array.isArray(data.questions) ||
            data.questions.length !== 15
        ) {
            throw new Error("Expected 15 questions.");
        }

        questions = data.questions;

        answers = new Array(questions.length).fill(null);

        currentQuestion = 0;

        renderQuestion();

        selectionMessage.textContent =
            "YOUR QUEST IS READY! SELECT AN ANSWER.";

    } catch (error) {

        console.error("Loading error:", error);

        questionText.textContent = "ARCADE CONNECTION LOST!";

        questionKicker.textContent = "SERVER ERROR";

        instruction.textContent = error.message;

        selectionMessage.textContent =
            "CHECK YOUR BACKEND AND RETRY.";

        loadFailed = true;

        nextButton.textContent = "RETRY CONNECTION";
        nextButton.disabled = false;

    } finally {

        isLoading = false;
        resetButton.disabled = questions.length === 0;

    }
}


// =========================================
// DISPLAY CURRENT QUESTION
// =========================================

function renderQuestion() {

    const question = questions[currentQuestion];

    if (!question) {
        console.error("Question not found.");
        return;
    }

    selectedAnswer = null;

    questionCounter.textContent =
        `QUESTION ${String(currentQuestion + 1).padStart(2, "0")} / ${questions.length}`;

    const progress =
        ((currentQuestion + 1) / questions.length) * 100;

    progressFill.style.width = `${progress}%`;

    questionKicker.textContent =
        `MISSION ${String(currentQuestion + 1).padStart(2, "0")} — PERSONALITY SCENE`;

    questionText.textContent = question.text;

    instruction.textContent =
        "Choose the action that feels most natural to you.";

    answerGrid.innerHTML = "";


    // Create answer buttons dynamically.

    question.options.forEach((option, index) => {

        const button = document.createElement("button");

        button.type = "button";
        button.className = "answer-option";

        button.setAttribute("aria-pressed", "false");

        const number = document.createElement("span");

        number.className = "option-number";

        number.textContent =
            String(index + 1).padStart(2, "0");


        const text = document.createElement("span");

        text.className = "option-text";

        text.textContent = option.text;


        const arrow = document.createElement("span");

        arrow.className = "option-arrow";

        arrow.textContent = "↗";


        button.append(number, text, arrow);


        button.addEventListener("click", () => {

            selectAnswer(button, option.id);

        });


        answerGrid.appendChild(button);

    });


    nextButton.disabled = true;

    nextButton.hidden = false;

    nextButton.textContent =
        currentQuestion === questions.length - 1
            ? "SUBMIT ANSWERS →"
            : "NEXT →";

    selectionMessage.textContent =
        "SELECT ONE ANSWER TO CONTINUE";

}


// =========================================
// SELECT ANSWER
// =========================================

function selectAnswer(button, optionId) {

    if (isSubmitting || quizFinished) return;

    const buttons =
        answerGrid.querySelectorAll(".answer-option");

    buttons.forEach((item) => {

        item.classList.remove("is-selected");

        item.setAttribute("aria-pressed", "false");

    });


    button.classList.add("is-selected");

    button.setAttribute("aria-pressed", "true");

    selectedAnswer = optionId;

    nextButton.disabled = false;

    selectionMessage.textContent =
        `ANSWER ${optionId} SELECTED`;

}


// =========================================
// NEXT BUTTON
// =========================================

async function handleNext() {

    // Retry question loading.

    if (loadFailed) {
        await loadQuestions();
        return;
    }

    // Prevent duplicate clicks.

    if (
        quizFinished ||
        isSubmitting ||
        isLoading
    ) {
        return;
    }

    if (selectedAnswer === null) {
        return;
    }


    // Save selected answer.

    answers[currentQuestion] = selectedAnswer;


    // Move to the next question.

    if (currentQuestion < questions.length - 1) {

        currentQuestion++;

        renderQuestion();

    } else {

        await submitAnswers();

    }

}


nextButton.addEventListener("click", handleNext);


// =========================================
// SUBMIT ANSWERS TO BACKEND
// =========================================

async function submitAnswers() {

    if (isSubmitting || quizFinished) return;

    isSubmitting = true;
    resetButton.disabled = true;

    nextButton.disabled = true;

    nextButton.textContent = "SUBMITTING...";

    selectionMessage.textContent =
        "CALCULATING YOUR PERSONALITY...";


    try {

        const { response, data } = await requestJSON(
            `${API_BASE_URL}/results/`,
            {
                method: "POST",

                headers: {
                    "Content-Type": "application/json"
                },

                body: JSON.stringify({
                    answers: answers
                })
            }
        );


        if (!response.ok) {

            const detail =
                typeof data.detail === "string"
                    ? data.detail
                    : JSON.stringify(data.detail || data);

            throw new Error(detail);

        }


        // Verify backend response.

        if (
            !data.scores ||
            !data.dominant_character ||
            data.result_id === undefined
        ) {

            throw new Error("Invalid result received.");

        }


        console.log("CHARACTR RESULT:", data);


        // Display final result.

        showResults(data);


    } catch (error) {

        console.error("Submission error:", error);

        selectionMessage.textContent =
            "SUBMISSION FAILED: " + error.message;

        nextButton.textContent = "RETRY SUBMISSION";

        nextButton.disabled = false;

    } finally {

        isSubmitting = false;
        resetButton.disabled = quizFinished;

    }

}


// =========================================
// CHARACTER INFORMATION
// =========================================

const characters = {

    explorer: {
        name: "THE EXPLORER",
        icon: "🧭",
        description:
            "You enjoy discovery, new experiences and unexpected adventures."
    },

    deep_thinker: {
        name: "THE DEEP THINKER",
        icon: "🧠",
        description:
            "You enjoy reflection, understanding and looking beyond the obvious."
    },

    clever: {
        name: "THE CLEVER ONE",
        icon: "⚡",
        description:
            "You enjoy finding smart solutions and approaching challenges strategically."
    },

    leader: {
        name: "THE LEADER",
        icon: "🦸",
        description:
            "You enjoy taking initiative and helping groups move forward."
    },

    creator: {
        name: "THE CREATOR",
        icon: "🎨",
        description:
            "You enjoy imagination, originality and bringing fresh ideas to life."
    },

    empath: {
        name: "THE EMPATH",
        icon: "💚",
        description:
            "You value understanding others and meaningful connections."
    }

};


// =========================================
// DISPLAY FINAL RESULTS
// =========================================

function showResults(result) {

    const dominant =
        characters[result.dominant_character];

    if (!dominant) {
        throw new Error("Unknown character received.");
    }


    // Prepare six score bars.

    const scoreRows = Object.entries(characters).map(
        ([key, character]) => {

            const rawScore = Number(result.scores[key]);

            const score = Number.isFinite(rawScore)
                ? Math.max(0, Math.min(100, rawScore))
                : 0;

            return `
                <div class="result-score">

                    <div class="result-score-label">
                        <span>${character.icon} ${character.name}</span>
                        <strong>${score}%</strong>
                    </div>

                    <div class="result-score-track">

                        <div
                            class="result-score-fill"
                            style="width: ${score}%">
                        </div>

                    </div>

                </div>
            `;

        }
    ).join("");


    try { localStorage.setItem(RESULT_KEY, JSON.stringify(result)); } catch (_) {}
    stage.classList.add("showing-results");
    // Hide question progress.

    progressInfo.style.display = "none";

    progressTrack.style.display = "none";


    quizHeader.innerHTML = `
        <span>✦ YOUR CHARACTER HAS BEEN REVEALED</span>
        <span class="live-tag">QUEST COMPLETE</span>
    `;


    // Replace question area with results.

    questionContent.innerHTML = `

        <div class="result-screen">

            <p class="question-kicker">
                QUEST COMPLETE — YOUR CHARACTER PROFILE
            </p>

            <div class="result-icon">
                ${dominant.icon}
            </div>

            <h1 class="result-title">
                ${dominant.name}
            </h1>

            <p class="result-description">
                ${dominant.description}
            </p>

            <h3 class="result-subheading">
                YOUR SIX CHARACTER DIMENSIONS
            </h3>

            <div class="result-score-list">
                ${scoreRows}
            </div>

            <p class="result-id">
                SAVED RESULT ID: ${Number(result.result_id)}
            </p>

            <div class="result-actions">
            <button type="button" id="copyResult" class="restart-button">COPY SCORES</button>
            <button
                type="button"
                id="restartButton"
                class="restart-button">

                RESTART GAME ↻

            </button>
            </div>

        </div>

    `;


    selectionMessage.textContent =
        "RESULT SAVED! YOUR SCORES STAY HERE UNTIL YOU RESTART.";

    // IMPORTANT: Hide NEXT after result appears.

    nextButton.hidden = true;
    resetButton.hidden = true;

    nextButton.disabled = true;

    quizFinished = true;


    // Separate restart button.

    document
        .getElementById("restartButton")
        .addEventListener("click", restartQuiz);
    document.getElementById("copyResult").addEventListener("click", async () => {
        try {
            await navigator.clipboard.writeText(dominant.name + "\n" + Object.entries(characters).map(([key,c]) => `${c.name}: ${Number(result.scores[key])}%`).join("\n"));
            selectionMessage.textContent = "SCORES COPIED!";
        } catch (_) { selectionMessage.textContent = "COPY UNAVAILABLE IN THIS BROWSER."; }
    });
    stage.scrollTop = 0;
    questionContent.querySelector(".result-title").setAttribute("tabindex", "-1");
    questionContent.querySelector(".result-title").focus({preventScroll:true});

}


// =========================================
// RESTART WITHOUT RELOADING THE PAGE
// =========================================

function restartQuiz() {

    if (isLoading || isSubmitting) return;
    try { localStorage.removeItem(RESULT_KEY); } catch (_) {}
    stage.classList.remove("showing-results");

    // Reset all quiz variables.

    currentQuestion = 0;

    selectedAnswer = null;

    answers = new Array(questions.length).fill(null);

    quizFinished = false;

    isSubmitting = false;

    loadFailed = false;


    // Restore original quiz HTML.

    questionContent.innerHTML = originalQuestionHTML;

    quizHeader.innerHTML = originalHeaderHTML;


    // Refresh elements that were replaced.

    cacheQuestionElements();


    // Restore progress display.

    progressInfo.style.display = "";

    progressTrack.style.display = "";

    progressFill.style.width = "6.666%";


    // Restore navigation button.

    nextButton.hidden = false;
    resetButton.hidden = false;
    resetButton.disabled = false;

    nextButton.disabled = true;

    nextButton.textContent = "NEXT →";


    selectionMessage.textContent =
        "NEW QUEST STARTED!";


    // Start again from question one.

    if (questions.length) renderQuestion();
    else loadQuestions();
    stage.scrollTop = 0;

}


// =========================================
// INFINITE COMIC CHARACTER PARADE
// =========================================

resetButton.addEventListener("click", () => {
    if (isLoading || isSubmitting || quizFinished || !questions.length) return;
    if ((currentQuestion > 0 || selectedAnswer !== null) &&
        !window.confirm("Reset the game? Your current answers will be lost.")) return;
    restartQuiz();
});

function setupContinuousMarquees() {

    const tracks = document.querySelectorAll(".comic-track");

    tracks.forEach((track) => {

        const originalGroup =
            track.querySelector(".comic-group");

        if (!originalGroup) return;


        // Save one group as the template.

        const template = originalGroup.cloneNode(true);


        // Remove the old groups.

        track.replaceChildren();


        // Add the first group.

        const firstGroup = template.cloneNode(true);

        track.appendChild(firstGroup);


        // Calculate group width.

        const groupWidth =
            firstGroup.getBoundingClientRect().width;

        if (!groupWidth) return;


        // Add enough copies to fill the viewport.

        const requiredWidth =
            window.innerWidth + groupWidth * 2;

        while (track.scrollWidth < requiredWidth) {

            const copy = template.cloneNode(true);

            copy.setAttribute("aria-hidden", "true");

            track.appendChild(copy);

        }


        // Set exact animation distance.

        track.style.setProperty(
            "--cycle-distance",
            `${groupWidth}px`
        );


        // Maintain consistent movement speed.

        const duration = groupWidth / 32;

        track.style.setProperty(
            "--marquee-duration",
            `${duration}s`
        );

    });

}


// =========================================
// RESIZE HANDLING
// =========================================

let resizeTimer;

window.addEventListener("resize", () => {

    clearTimeout(resizeTimer);

    resizeTimer = setTimeout(() => {

        setupContinuousMarquees();

    }, 250);

});


// =========================================
// START APPLICATION
// =========================================

setupContinuousMarquees();
let savedResult;
try { savedResult = JSON.parse(localStorage.getItem(RESULT_KEY)); } catch (_) {}
if (savedResult && savedResult.scores && characters[savedResult.dominant_character]) showResults(savedResult);
else loadQuestions();
