# What counts as proof

| You changed | Run this | It proves |
| --- | --- | --- |
| a function | a test that failed before the change | the behaviour, for the inputs in the test |
| a command-line program | the program itself, with good input and with bad input; look at the output and the exit code | what the user will see |
| a server | a real request; look at the status, the headers and the body | the route is connected |
| a page | the page in a browser at a wide and a narrow size | it can be used |
| a file maker | open the file with another program than the one that wrote it | the file is valid |
| a package | install the packed file in an empty folder and use it there | nothing is missing from the package |
| speed | the same measurement before and after, more than once | the difference is larger than the noise |

These prove nothing:
- "It should work now", or a green type check for a change in behaviour.
- A test that also passes without your change. Undo the change once to see it fail when you are not sure.
- A test that only checks what a stand-in was told to answer.
- A command whose output you cut off or whose exit code you lost in a pipe.
- An old result. Run the check again after the last edit.

Try the cases that fit the change: empty input, very long input, a name with a space or a non-English letter, the same
action twice, two at once, a stop in the middle, a file that is not there, no right to write.

When a check cannot run here (no account, no device), say so and name the exact step the user can do. Do not replace it
with a weaker check without saying it.
