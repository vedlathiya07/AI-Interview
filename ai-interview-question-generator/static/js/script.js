document.addEventListener('DOMContentLoaded', () => {
    // DOM Element Selections
    const generatorForm = document.getElementById('generator-form');
    const topicInput = document.getElementById('topic-input');
    const difficultySelect = document.getElementById('difficulty-select');
    const typeSelect = document.getElementById('type-select');
    const countSelect = document.getElementById('count-select');
    const generateBtn = document.getElementById('generate-btn');
    const btnText = generateBtn.querySelector('.btn-text');
    const btnLoader = generateBtn.querySelector('.btn-loader');
    
    const outputContent = document.getElementById('output-content');
    const emptyView = document.getElementById('empty-view');
    const loadingView = document.getElementById('loading-view');
    const errorView = document.getElementById('error-view');
    const errorMessage = document.getElementById('error-message');
    const resultsView = document.getElementById('results-view');
    const questionsOutput = document.getElementById('questions-output');
    
    const copyBtn = document.getElementById('copy-btn');
    const clearBtn = document.getElementById('clear-btn');
    const toast = document.getElementById('toast');
    const toastMessage = document.getElementById('toast-message');
    
    const quickTags = document.querySelectorAll('.suggested-tags .tag');

    // Keep track of the raw text for copying
    let rawGeneratedText = '';

    // Quick Tag Click Handler
    quickTags.forEach(tag => {
        tag.addEventListener('click', () => {
            topicInput.value = tag.textContent;
            topicInput.focus();
        });
        // Enable keyboard navigation for tags
        tag.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                topicInput.value = tag.textContent;
                topicInput.focus();
            }
        });
    });

    // Form Submission Event
    generatorForm.addEventListener('submit', async (e) => {
        e.preventDefault();

        // 1. Client-side Validation
        const topic = topicInput.value.trim();
        const difficulty = difficultySelect.value;
        const questionType = typeSelect.value;
        const count = countSelect.value;

        if (!topic) {
            showToast('Please enter a topic or skill.', 'error');
            topicInput.focus();
            return;
        }

        if (!difficulty) {
            showToast('Please select a difficulty level.', 'error');
            difficultySelect.focus();
            return;
        }

        if (!questionType) {
            showToast('Please select a question type.', 'error');
            typeSelect.focus();
            return;
        }

        // 2. Adjust UI state to Loading
        setLoadingState(true);

        try {
            // 3. Make fetch POST request
            const response = await fetch('/generate', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    topic,
                    difficulty,
                    question_type: questionType,
                    count
                })
            });

            const result = await response.json();

            // 4. Handle response states
            if (response.ok && result.success) {
                rawGeneratedText = result.questions;
                renderQuestions(result.questions);
                setViewState('results');
                showToast('Questions generated successfully!', 'success');
            } else {
                // Server validation or API error
                throw new Error(result.error || 'Failed to generate questions. Please try again.');
            }

        } catch (err) {
            console.error('Error generating questions:', err);
            errorMessage.textContent = err.message || 'An unexpected connection error occurred. Check if the server is running.';
            setViewState('error');
            showToast('Failed to generate questions.', 'error');
        } finally {
            setLoadingState(false);
        }
    });

    // Copy to Clipboard Action
    copyBtn.addEventListener('click', () => {
        if (!rawGeneratedText) return;

        navigator.clipboard.writeText(rawGeneratedText)
            .then(() => {
                showToast('Questions copied to clipboard!', 'success');
            })
            .catch(err => {
                console.error('Failed to copy text: ', err);
                showToast('Failed to copy text. Please select and copy manually.', 'error');
            });
    });

    // Clear Screen Action
    clearBtn.addEventListener('click', () => {
        rawGeneratedText = '';
        questionsOutput.innerHTML = '';
        generatorForm.reset();
        setViewState('empty');
        showToast('Screen cleared.', 'success');
    });

    // Toggle Loading Screen and Buttons
    function setLoadingState(isLoading) {
        if (isLoading) {
            generateBtn.disabled = true;
            btnText.classList.add('hidden');
            btnLoader.classList.remove('hidden');
            setViewState('loading');
        } else {
            generateBtn.disabled = false;
            btnText.classList.remove('hidden');
            btnLoader.classList.add('hidden');
        }
    }

    // Manage Views (Empty, Loading, Error, Results)
    function setViewState(view) {
        // Hide all views initially
        emptyView.classList.add('hidden');
        loadingView.classList.add('hidden');
        errorView.classList.add('hidden');
        resultsView.classList.add('hidden');
        
        // Hide action buttons by default
        copyBtn.classList.add('hidden');
        clearBtn.classList.add('hidden');

        // Remove wrapper classes
        outputContent.classList.remove('empty-state', 'error-state');

        switch(view) {
            case 'empty':
                emptyView.classList.remove('hidden');
                outputContent.classList.add('empty-state');
                break;
            case 'loading':
                loadingView.classList.remove('hidden');
                break;
            case 'error':
                errorView.classList.remove('hidden');
                outputContent.classList.add('error-state');
                break;
            case 'results':
                resultsView.classList.remove('hidden');
                copyBtn.classList.remove('hidden');
                clearBtn.classList.remove('hidden');
                break;
        }
    }

    // Formats Gemini's markdown and injects it as HTML
    function renderQuestions(markdownText) {
        if (!markdownText) return;
        
        // 1. Basic HTML Escaping for Safety
        let html = markdownText
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;");

        // 2. Parse Code Blocks: ```lang ... ``` -> <pre><code>...</code></pre>
        html = html.replace(/```([\w-]*)\n([\s\S]*?)\n```/g, (match, lang, code) => {
            return `<pre><code class="language-${lang}">${code.trim()}</code></pre>`;
        });

        // 3. Parse Inline Code: `code` -> <code>code</code>
        html = html.replace(/`([^`]+)`/g, '<code>$1</code>');

        // 4. Parse Headers:
        // ### Header -> <h3>Header</h3>
        html = html.replace(/^###\s+(.+)$/gm, '<h3>$1</h3>');
        // ## Header -> <h2>Header</h2>
        html = html.replace(/^##\s+(.+)$/gm, '<h2>$1</h2>');
        // # Header -> <h1>Header</h1>
        html = html.replace(/^#\s+(.+)$/gm, '<h1>$1</h1>');

        // 5. Parse Bold Text: **text** -> <strong>text</strong>
        html = html.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');

        // 6. Highlight/Format Interview Questions
        // Formats lines starting with digits (e.g. "1. ") or Q/Question prefixes
        html = html.replace(/^(Question\s+\d+:|\d+\.\s+)(.+)$/gm, '<div class="interview-question-title">$1 $2</div>');

        // 7. Group Answers & Approaches into Callout Cards
        // We will scan lines for keywords like "Answer:", "Sample Answer:", etc.
        const answerKeywords = [
            "Answer:", "Short Answer:", "Correct Answer:", "Explanation:", 
            "Sample Answer:", "Professional Answer:", "Expected Approach:", 
            "Approach:", "Optimal Approach:"
        ];
        
        let lines = html.split('\n');
        let inAnswerCard = false;
        let formattedLines = [];

        for (let line of lines) {
            let trimmed = line.trim();
            
            // Check if this line starts with an answer label
            let startsWithKeyword = answerKeywords.some(keyword => {
                return trimmed.startsWith(`&lt;strong&gt;${keyword}`) || 
                       trimmed.startsWith(`<strong>${keyword}`) ||
                       trimmed.startsWith(keyword);
            });

            if (startsWithKeyword) {
                if (inAnswerCard) {
                    formattedLines.push('</div>'); // Close previous card
                }
                formattedLines.push('<div class="interview-answer-card">');
                inAnswerCard = true;
            } else if (trimmed === "" || trimmed.startsWith('<div class="interview-question-title">') || trimmed.startsWith('<h3>') || trimmed.startsWith('<h2>') || trimmed.startsWith('<h1>')) {
                // If we reach a new heading, empty separator, or question title, seal off the answer card
                if (inAnswerCard) {
                    formattedLines.push('</div>');
                    inAnswerCard = false;
                }
            }

            formattedLines.push(line);
        }

        if (inAnswerCard) {
            formattedLines.push('</div>');
        }

        html = formattedLines.join('\n');

        // 8. Bullet list rendering
        html = html.replace(/^\s*[\*\-]\s+(.+)$/gm, '<li>$1</li>');

        // 9. Process remaining linebreaks (but avoid inserting double breaks inside block containers)
        html = html.replace(/\n/g, '<br>');
        
        // Clean up redundant tags
        html = html.replace(/(<br>){2,}/g, '<br><br>');
        
        // Inject into output container
        questionsOutput.innerHTML = html;
        
        // Auto-scroll to top of output on load
        outputContent.scrollTop = 0;
    }

    // Trigger Toast Notification
    function showToast(message, type = 'success') {
        toastMessage.textContent = message;
        
        // Customize toast border/colors based on type
        if (type === 'error') {
            toast.style.borderColor = 'rgba(239, 68, 68, 0.4)';
            toast.querySelector('svg').style.color = '#ef4444';
            toast.querySelector('path').style.stroke = '#ef4444';
            toastMessage.style.color = '#f87171';
        } else {
            toast.style.borderColor = 'rgba(16, 185, 129, 0.4)';
            toast.querySelector('svg').style.color = '#10b981';
            toast.querySelector('path').style.stroke = '#10b981';
            toastMessage.style.color = '#34d399';
        }

        toast.classList.remove('hidden');
        // Small delay for CSS transitions to kick in
        setTimeout(() => {
            toast.classList.add('show');
        }, 50);

        // Hide after 3 seconds
        setTimeout(() => {
            toast.classList.remove('show');
            setTimeout(() => {
                toast.classList.add('hidden');
            }, 300);
        }, 3000);
    }
});
