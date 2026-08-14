# backend/services/resumeParser.py — Intelligent Resume Parser & Skill Extractor Microservice
import re
from typing import Dict, Any, List

class ResumeParser:
    TECH_KEYWORDS = {
        "Python": ["python", "django", "fastapi", "flask", "numpy", "pandas"],
        "JavaScript / React": ["javascript", "react", "react.js", "jsx", "vite", "redux"],
        "Java": ["java", "spring", "spring boot", "hibernate", "maven"],
        "Node.js": ["node", "node.js", "express", "express.js", "npm"],
        "SQL / Database": ["sql", "sqlite", "mysql", "postgresql", "oracle", "mongodb"],
        "DevOps / Cloud": ["docker", "kubernetes", "aws", "azure", "ci/cd", "git"],
        "QA / Testing": ["testing", "qa", "selenium", "jest", "pytest", "automation"]
    }

    def extract_text(self, sample_text: str) -> str:
        return sample_text.lower()

    def parse_resume_text(self, text: str) -> Dict[str, Any]:
        text_lower = text.lower()
        extracted_skills = []
        tech_score = 5.0
        wa_score = 5.0

        for category, keywords in self.TECH_KEYWORDS.items():
            matches = [kw for kw in keywords if kw in text_lower]
            if matches:
                extracted_skills.append(category)
                tech_score += len(matches) * 0.8

        # Extract Experience Years via Regex (e.g., "5 years experience" or "3+ yrs")
        exp_match = re.search(r'(\d+)\s*\+?\s*(years?|yrs?)', text_lower)
        exp_years = int(exp_match.group(1)) if exp_match else 2

        if exp_years >= 5:
            wa_score += 3.0
        elif exp_years >= 3:
            wa_score += 2.0
        else:
            wa_score += 1.0

        tech_score = min(10.0, round(tech_score, 1))
        wa_score = min(10.0, round(wa_score, 1))

        return {
            "parsed_skills": extracted_skills,
            "tech_skill_lvl": tech_score,
            "wa_skill_lvl": wa_score,
            "extracted_exp_years": exp_years,
            "confidence_score": round(min(1.0, len(extracted_skills) * 0.25), 2)
        }

if __name__ == "__main__":
    sample_resume = """
    John Doe - Senior Software Engineer
    Experience: 6 years of experience in fullstack web development.
    Skills: Python, FastAPI, React.js, JavaScript, Node.js, Express, PostgreSQL, Docker, AWS.
    Certifications: AWS Certified Developer.
    """
    parser = ResumeParser()
    result = parser.parse_resume_text(sample_resume)
    print("Parsed Resume Result:", result)
