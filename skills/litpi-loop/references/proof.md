# What counts as proof

| You changed | Run this | It proves |
| --- | --- | --- |
| a function | a test that failed before the change | the behaviour, for the inputs in the test |
| a command-line program | the program, with good input and bad; read the output and exit code | what the user sees |
| a server | a real request; read status, headers and body, for success and for an error | the route is connected |
| a page | the page in a browser at a wide and a narrow size | it can be used |
| a file maker | open the file with another program than the one that wrote it | the file is valid |
| a package | install the packed file in an empty folder and use it there | nothing is missing from it |
| a refactor | the characterization checks; the command's output against the output saved before | behaviour is kept |
| stored data | run it on a copy; count rows before and after; run it twice | it is complete and repeatable |
| a setting or flag | start the program with it on and off and see the difference | the setting is read |
| speed | the same measurement before and after, five runs or more | the gain is larger than the spread |

These prove nothing:
- "It should work now", or a green type check for a change in behaviour.
- A test that also passes without your change. Undo the change once to see it fail when you are not sure.
- A test that only checks what a stand-in was told to answer.
- A command whose output you cut off, or whose exit code you lost in a pipe: `cmd | tail` reports the exit code of
  `tail`. Send the output to a file, and read the exit code of the command itself.
- An old result. Run the check again after the last edit.
- "The server started." A request that comes back with the right body proves the route; a started server proves a
  port.

## The cases that fit the change

Pick from these, not all of them: empty input, very long input, a name with a space or a non-English letter, the
same action twice, two at once, a stop in the middle, a file that is not there, no right to write. A feature that
reads input gets the empty one and the odd-letter one. A feature that writes gets the twice and the
no-right-to-write.

For something with an interface to another program (a status code, a file format, a JSON shape) check both sides of
the line: what it sends when all is well, and what it sends when it fails. A suite that was green before you came
leaves a boundary untested if nobody wrote that test.

## Cleaning up

Write down each thing you start, at the moment you start it, and end it before you finish:

- a server or watcher: stop it, then check that it is gone. `kill -0 <pid>` fails when the process is gone, and
  `lsof -i :<port>` prints nothing when the port is free;
- a background job, a browser or another program: close it the way it expects, and look again;
- a temp folder or file: delete exactly the paths you made, and no pattern that could match more.

Say in your last message that you stopped them. Anything left behind is a reason to say "not done".

## When a check cannot run here

No account, no device, no network: say so, and name the exact step the user can do. Say it whenever you replace the
check with a weaker one.
