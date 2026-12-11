#!/usr/bin/env node

import { createProgram } from '../cli';

createProgram().parseAsync(process.argv);
