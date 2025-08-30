const { spawn } = require('child_process');
const path = require('path');

const runApp = () => {
    const mainScriptArgs = [path.join(__dirname, 'main.js'), ...process.argv.slice(2)];
    console.log([process.argv[0], ...mainScriptArgs].join('\n'));

    const childProcess = spawn(process.argv[0], mainScriptArgs, {
        stdio: ['inherit', 'inherit', 'inherit', 'ipc']
    });

    childProcess.on('message', (message) => {
        if (message === 'reset') {
            console.log('Restarting Bot...');
            childProcess.kill();
            runApp();
        }
    });

    childProcess.on('exit', (exitCode) => {
        console.error('Exited with code:', exitCode);
        if (exitCode == '.' || exitCode === 1) {
            runApp();
        }
    });
}

runApp();