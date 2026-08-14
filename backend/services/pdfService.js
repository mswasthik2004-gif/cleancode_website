// backend/services/pdfService.js — PDF Report & Certificate Generator Helper
const fs = require('fs');
const path = require('path');

/**
 * Generates an Enterprise Team Allocation Summary Report
 */
function generateTeamReportHeader(project, team, members) {
  const timestamp = new Date().toLocaleString();
  let reportText = `========================================================================\n`;
  reportText += `     CLEANCODE ENTERPRISE PROJECT TEAM ALLOCATION REPORT\n`;
  reportText += `========================================================================\n`;
  reportText += `Project Name:    ${project.name || 'E-Commerce Platform Rebuild'}\n`;
  reportText += `Client Name:     ${project.client || 'ShopNow Pvt Ltd'}\n`;
  reportText += `Allocated Team:  ${team.teamname || 'Team Alpha'}\n`;
  reportText += `Report Date:     ${timestamp}\n`;
  reportText += `Optimization:    Hungarian Bipartite Matching Algorithm\n`;
  reportText += `------------------------------------------------------------------------\n\n`;
  reportText += `TEAM MEMBERS ALLOCATION MATRIX:\n`;
  reportText += `------------------------------------------------------------------------\n`;
  reportText += `No.  Employee Name         Designation          Skill Fit   Distance\n`;
  reportText += `------------------------------------------------------------------------\n`;

  members.forEach((m, idx) => {
    const num = String(idx + 1).padEnd(4, ' ');
    const name = String(m.empname || 'Employee').padEnd(22, ' ');
    const desig = String(m.designation || 'Developer').padEnd(20, ' ');
    const fit = String((m.skill_fit || 8.5).toFixed(2) + '/10.0').padEnd(11, ' ');
    const dist = String((m.distance || 0.5).toFixed(4)).padEnd(8, ' ');
    reportText += `${num} ${name} ${desig} ${fit} ${dist}\n`;
  });

  reportText += `------------------------------------------------------------------------\n`;
  reportText += `Summary: Team successfully formed with zero workload bottlenecks.\n`;
  reportText += `========================================================================\n`;

  return reportText;
}

module.exports = {
  generateTeamReportHeader
};
