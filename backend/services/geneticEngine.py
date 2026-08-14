# backend/services/geneticEngine.py — Genetic Algorithm for Multi-Project Team Selection
import random
import math
import time
from typing import List, Dict, Any

class MultiProjectGeneticEngine:
    def __init__(self, developers: List[Dict[str, Any]], projects_requirements: List[Dict[str, Any]], pop_size: int = 50, generations: int = 50):
        self.developers = developers
        self.projects_requirements = projects_requirements
        self.pop_size = pop_size
        self.generations = generations
        self.num_devs = len(developers)
        self.num_reqs = len(projects_requirements)

    def calculate_skill_fit(self, dev: Dict[str, Any], req: Dict[str, Any]) -> float:
        score = 0.0
        if dev.get('techid') == req.get('techid'):
            score += (float(dev.get('tech_skill_lvl', 0)) / 10.0) * 6.0
        if dev.get('workareaid') == req.get('workareaid'):
            score += (float(dev.get('wa_skill_lvl', 0)) / 10.0) * 2.5
        exp_match = min(float(dev.get('exp', 0)) / max(float(req.get('exp', 1)), 1.0), 1.0) * 1.5
        score += exp_match
        return round(score, 2)

    def fitness(self, chromosome: List[int]) -> float:
        # chromosome[i] = developer index assigned to requirement slot i (-1 if unassigned)
        total_fit = 0.0
        used_devs = {}
        
        for req_idx, dev_idx in enumerate(chromosome):
            if dev_idx != -1 and dev_idx < self.num_devs:
                dev = self.developers[dev_idx]
                req = self.projects_requirements[req_idx]
                fit = self.calculate_skill_fit(dev, req)
                total_fit += fit
                used_devs[dev_idx] = used_devs.get(dev_idx, 0) + 1
        
        # Penalize duplicate developer assignments across competing projects
        duplicate_penalty = sum(max(0, count - 1) * 5.0 for count in used_devs.values())
        return max(0.0, total_fit - duplicate_penalty)

    def create_initial_population(self) -> List[List[int]]:
        population = []
        for _ in range(self.pop_size):
            chromosome = []
            for _ in range(self.num_reqs):
                # 80% chance to assign a random developer, 20% unassigned
                if random.random() < 0.8 and self.num_devs > 0:
                    chromosome.append(random.randint(0, self.num_devs - 1))
                else:
                    chromosome.append(-1)
            population.append(chromosome)
        return population

    def crossover(self, parent1: List[int], parent2: List[int]) -> tuple:
        if self.num_reqs <= 1:
            return parent1[:], parent2[:]
        pt = random.randint(1, self.num_reqs - 1)
        child1 = parent1[:pt] + parent2[pt:]
        child2 = parent2[:pt] + parent1[pt:]
        return child1, child2

    def mutate(self, chromosome: List[int], mutation_rate: float = 0.1) -> List[int]:
        mutated = chromosome[:]
        for i in range(len(mutated)):
            if random.random() < mutation_rate:
                if random.random() < 0.8 and self.num_devs > 0:
                    mutated[i] = random.randint(0, self.num_devs - 1)
                else:
                    mutated[i] = -1
        return mutated

    def solve(self) -> Dict[str, Any]:
        start_time = time.time()
        population = self.create_initial_population()
        best_chromosome = None
        best_fit_score = -1.0

        for gen in range(self.generations):
            # Sort by fitness descending
            population.sort(key=lambda chrom: self.fitness(chrom), reverse=True)
            current_best = population[0]
            current_fit = self.fitness(current_best)

            if current_fit > best_fit_score:
                best_fit_score = current_fit
                best_chromosome = current_best[:]

            # Elitism: Keep top 20%
            new_pop = population[:max(2, int(self.pop_size * 0.2))]

            # Generate rest of population via Crossover & Mutation
            while len(new_pop) < self.pop_size:
                p1 = random.choice(population[:int(self.pop_size * 0.5)])
                p2 = random.choice(population[:int(self.pop_size * 0.5)])
                c1, c2 = self.crossover(p1, p2)
                new_pop.append(self.mutate(c1))
                if len(new_pop) < self.pop_size:
                    new_pop.append(self.mutate(c2))

            population = new_pop

        exec_time_ms = round((time.time() - start_time) * 1000, 3)

        # Build assignment result
        assignments = []
        assigned_fits = []
        for req_idx, dev_idx in enumerate(best_chromosome):
            if dev_idx != -1 and dev_idx < self.num_devs:
                dev = self.developers[dev_idx]
                req = self.projects_requirements[req_idx]
                fit = self.calculate_skill_fit(dev, req)
                assignments.append({
                    "requirement": req,
                    "developer": dev,
                    "skill_fit": fit
                })
                assigned_fits.append(fit)

        avg_fit = round(sum(assigned_fits) / len(assigned_fits), 2) if assigned_fits else 0.0

        return {
            "strategy": "Genetic Algorithm Multi-Project",
            "generations": self.generations,
            "population_size": self.pop_size,
            "total_assigned": len(assignments),
            "avg_skill_fit": avg_fit,
            "total_fitness_score": round(best_fit_score, 2),
            "execution_time_ms": exec_time_ms,
            "assignments": assignments
        }

if __name__ == "__main__":
    # Test execution
    devs = [
        {"empid": 1, "empname": "Aditya", "techid": 1, "workareaid": 1, "tech_skill_lvl": 9.0, "wa_skill_lvl": 8.5, "exp": 5},
        {"empid": 2, "empname": "Priya", "techid": 2, "workareaid": 2, "tech_skill_lvl": 8.0, "wa_skill_lvl": 9.0, "exp": 4},
        {"empid": 3, "empname": "Rahul", "techid": 1, "workareaid": 1, "tech_skill_lvl": 9.5, "wa_skill_lvl": 9.0, "exp": 6}
    ]
    reqs = [
        {"projectid": 1, "roleid": 1, "techid": 1, "workareaid": 1, "exp": 3},
        {"projectid": 2, "roleid": 2, "techid": 2, "workareaid": 2, "exp": 4}
    ]
    ga = MultiProjectGeneticEngine(devs, reqs)
    result = ga.solve()
    print("GA Result:", result)
